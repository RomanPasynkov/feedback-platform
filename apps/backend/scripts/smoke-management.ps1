param([string]$Base = 'http://127.0.0.1:3001/api')

$ErrorActionPreference = 'Stop'
$ownerSession = New-Object Microsoft.PowerShell.Commands.WebRequestSession
$studentSession = New-Object Microsoft.PowerShell.Commands.WebRequestSession
$moderatorSession = New-Object Microsoft.PowerShell.Commands.WebRequestSession
$runId = [guid]::NewGuid().ToString('N').Substring(0, 10)

function Send-Api {
  param([string]$Path, [string]$Method = 'GET', [object]$Body,
    [Microsoft.PowerShell.Commands.WebRequestSession]$Session)
  $options = @{ Uri = "$Base$Path"; Method = $Method; WebSession = $Session;
    SkipHttpErrorCheck = $true; TimeoutSec = 15 }
  if ($null -ne $Body) {
    $options.ContentType = 'application/json'
    $options.Body = ConvertTo-Json -InputObject $Body -Depth 8 -Compress
  } elseif ($Method -eq 'DELETE') {
    $options.ContentType = 'application/json'
    $options.Body = '{}'
  }
  $response = Invoke-WebRequest @options
  $data = if ($response.Content) { ConvertFrom-Json -InputObject $response.Content } else { $null }
  return [pscustomobject]@{ Status = [int]$response.StatusCode; Data = $data }
}

function Expect-Status {
  param($Response, [int]$Status, [string]$Step)
  if ($Response.Status -ne $Status) {
    throw "$Step`: expected $Status, got $($Response.Status): $($Response.Data | ConvertTo-Json -Compress -Depth 4)"
  }
  Write-Output "OK $Step ($Status)"
}

$owner = Send-Api '/auth/register' 'POST' @{ email = "owner-$runId@feedback.test";
  displayName = 'Тестовый владелец'; password = 'SmokePassword123!' } $ownerSession
Expect-Status $owner 201 'register owner'
$student = Send-Api '/auth/register' 'POST' @{ email = "student-$runId@feedback.test";
  displayName = 'Тестовый автор'; password = 'SmokePassword123!' } $studentSession
Expect-Status $student 201 'register student'
$moderator = Send-Api '/auth/register' 'POST' @{ email = "moderator-$runId@feedback.test";
  displayName = 'Тестовый модератор'; password = 'SmokePassword123!' } $moderatorSession
Expect-Status $moderator 201 'register moderator'

$created = Send-Api '/projects' 'POST' @{ name = "Smoke $runId"; description = 'Проверка полного сценария управления проектом.' } $ownerSession
Expect-Status $created 201 'create project'
$projectId = $created.Data.id
$empty = Send-Api "/projects/$projectId/catalog" 'GET' $null $ownerSession
Expect-Status $empty 200 'empty catalog'
if ($empty.Data.types.Count -ne 0 -or $empty.Data.statuses.Count -ne 0) { throw 'New project has unexpected defaults' }

$type = Send-Api "/projects/$projectId/catalog/types" 'POST' @{ name = 'Идея'; color = '#A594FF' } $ownerSession
Expect-Status $type 201 'create type'
$type2 = Send-Api "/projects/$projectId/catalog/types" 'POST' @{ name = 'Ошибка'; color = '#FF96A4' } $ownerSession
Expect-Status $type2 201 'create second type'
$status = Send-Api "/projects/$projectId/catalog/statuses" 'POST' @{ name = 'Новое'; color = '#A6AABD'; isInitial = $true } $ownerSession
Expect-Status $status 201 'create initial status'
if (-not $status.Data.isInitial) { throw 'First status is not initial' }
$status2 = Send-Api "/projects/$projectId/catalog/statuses" 'POST' @{ name = 'В работе'; color = '#E9B46B' } $ownerSession
Expect-Status $status2 201 'create second status'
$tag = Send-Api "/projects/$projectId/catalog/tags" 'POST' @{ name = 'Интерфейс'; color = '#81B7FF' } $ownerSession
Expect-Status $tag 201 'create tag'

Expect-Status (Send-Api "/projects/$projectId/join" 'POST' @{} $studentSession) 201 'student joins'
Expect-Status (Send-Api "/projects/$projectId/join" 'POST' @{} $moderatorSession) 201 'moderator joins'
$post = Send-Api '/posts' 'POST' @{ projectId = $projectId; title = 'Проверочная идея';
  description = 'Подробное описание проверочной идеи.'; type = $type.Data.key; tags = @($tag.Data.key) } $studentSession
Expect-Status $post 201 'student creates post'
if ($post.Data.status -ne $status.Data.key) { throw 'Post did not get project initial status' }
$postId = $post.Data.id

Expect-Status (Send-Api "/posts/$postId/status" 'PATCH' @{ status = $status2.Data.key } $moderatorSession) 403 'unprivileged status change rejected'
$role = Send-Api "/projects/$projectId/roles" 'POST' @{ name = 'Модератор'; color = '#9B87FF';
  permissions = @('project.posts.status.manage', 'project.posts.classification.manage', 'project.posts.delete') } $ownerSession
Expect-Status $role 201 'create role'
if ($role.Data.position -ne 1) { throw 'First role should be at the bottom with position 1' }
$managerRole = Send-Api "/projects/$projectId/roles" 'POST' @{ name = 'Управляющий ролями'; color = '#81B7FF';
  permissions = @('project.roles.manage', 'project.roles.assign', 'project.posts.status.manage',
    'project.posts.classification.manage', 'project.posts.delete') } $ownerSession
Expect-Status $managerRole 201 'create second role at bottom'
if ($managerRole.Data.position -ne 1) { throw 'New role should appear at the bottom' }
$ordered = Send-Api "/projects/$projectId/roles/order" 'PUT' @{ roleIds = @($managerRole.Data.id, $role.Data.id) } $ownerSession
Expect-Status $ordered 200 'owner reorders roles'
if ($ordered.Data[0].id -ne $managerRole.Data.id -or $ordered.Data[0].position -ne 2 -or $ordered.Data[1].position -ne 1) {
  throw 'Roles were not renumbered from top to bottom'
}
Expect-Status (Send-Api "/projects/$projectId/roles/order" 'PUT' @{ roleIds = @($role.Data.id) } $ownerSession) 400 'incomplete order rejected'
Expect-Status (Send-Api "/projects/$projectId/members/$($moderator.Data.id)/roles" 'PUT' @{ roleIds = @($role.Data.id) } $ownerSession) 200 'assign role'
Expect-Status (Send-Api "/projects/$projectId/roles/order" 'PUT' @{ roleIds = @($role.Data.id, $managerRole.Data.id) } $moderatorSession) 403 'role holder cannot reorder without permission'
Expect-Status (Send-Api "/projects/$projectId/members/$($moderator.Data.id)/roles" 'PUT' @{ roleIds = @($role.Data.id, $managerRole.Data.id) } $ownerSession) 200 'assign role manager'
Expect-Status (Send-Api "/projects/$projectId/roles/order" 'PUT' @{ roleIds = @($role.Data.id, $managerRole.Data.id) } $moderatorSession) 403 'role manager cannot move own role'
$lowerA = Send-Api "/projects/$projectId/roles" 'POST' @{ name = 'Нижняя А'; color = '#81B7FF'; permissions = @() } $moderatorSession
Expect-Status $lowerA 201 'role manager creates lower role'
$lowerB = Send-Api "/projects/$projectId/roles" 'POST' @{ name = 'Нижняя Б'; color = '#81B7FF'; permissions = @() } $moderatorSession
Expect-Status $lowerB 201 'role manager creates another lower role'
Expect-Status (Send-Api "/projects/$projectId/roles/order" 'PUT' @{
  roleIds = @($managerRole.Data.id, $role.Data.id, $lowerB.Data.id, $lowerA.Data.id)
} $moderatorSession) 200 'role manager reorders only lower roles'
Expect-Status (Send-Api "/posts/$postId/status" 'PATCH' @{ status = $status2.Data.key } $moderatorSession) 200 'moderator changes status'
Expect-Status (Send-Api "/posts/$postId/content" 'PATCH' @{ title = 'Чужой текст'; description = 'Модератор не должен это менять.' } $moderatorSession) 403 'moderator cannot edit author text'
Expect-Status (Send-Api "/posts/$postId/content" 'PATCH' @{ title = 'Уточнённая идея'; description = 'Автор обновил подробное описание.' } $studentSession) 200 'author edits own text'
Expect-Status (Send-Api "/posts/$postId/classification" 'PATCH' @{ type = $type2.Data.key; tags = @($tag.Data.key) } $moderatorSession) 200 'moderator changes classification'
Expect-Status (Send-Api "/projects/$projectId/catalog/tags/$($tag.Data.key)" 'DELETE' $null $ownerSession) 409 'used tag cannot be deleted'

$reset = Send-Api '/auth/password-reset/request' 'POST' @{ email = "student-$runId@feedback.test" } $studentSession
Expect-Status $reset 200 'request password reset'
if (-not $reset.Data.resetUrl) { throw 'Development reset link missing' }
$resetToken = ([uri]$reset.Data.resetUrl).Query.TrimStart('?').Split('&') | Where-Object { $_ -like 'reset=*' } | ForEach-Object { [uri]::UnescapeDataString($_.Substring(6)) }
Expect-Status (Send-Api '/auth/password-reset/confirm' 'POST' @{ token = $resetToken; password = 'NewSmokePassword123!' } $studentSession) 204 'confirm password reset'
$oldSession = Send-Api '/auth/me' 'GET' $null $studentSession
Expect-Status $oldSession 200 'old session request'
if ($null -ne $oldSession.Data) { throw 'Old session survived password reset' }
$newStudentSession = New-Object Microsoft.PowerShell.Commands.WebRequestSession
Expect-Status (Send-Api '/auth/login' 'POST' @{ email = "student-$runId@feedback.test"; password = 'NewSmokePassword123!' } $newStudentSession) 200 'login with new password'

Expect-Status (Send-Api "/posts/$postId" 'DELETE' $null $moderatorSession) 204 'moderator deletes post'
$afterDelete = Send-Api "/posts?projectId=$projectId" 'GET' $null $ownerSession
Expect-Status $afterDelete 200 'list after deletion'
if ($null -ne $afterDelete.Data -and @($afterDelete.Data).Count -ne 0) { throw 'Deleted post still appears' }
Expect-Status (Send-Api "/projects/$projectId/roles/$($lowerA.Data.id)" 'DELETE' $null $ownerSession) 204 'delete lower role A'
Expect-Status (Send-Api "/projects/$projectId/roles/$($lowerB.Data.id)" 'DELETE' $null $ownerSession) 204 'delete lower role B'
Expect-Status (Send-Api "/projects/$projectId/roles/$($role.Data.id)" 'DELETE' $null $ownerSession) 204 'delete role and assignments'
$afterRoleDelete = Send-Api "/projects/$projectId/roles" 'GET' $null $ownerSession
if ($afterRoleDelete.Data[0].position -ne 1) { throw 'Role positions were not renumbered after deletion' }
Expect-Status (Send-Api "/projects/$projectId/roles/$($managerRole.Data.id)" 'DELETE' $null $ownerSession) 204 'delete manager role and assignments'
$members = Send-Api "/projects/$projectId/members" 'GET' $null $ownerSession
if (@($members.Data | Where-Object { $_.id -eq $moderator.Data.id })[0].roleIds.Count -ne 0) { throw 'Role assignment survived deletion' }

$badEmail = "missing-$runId@feedback.test"
1..5 | ForEach-Object {
  Expect-Status (Send-Api '/auth/login' 'POST' @{ email = $badEmail; password = 'wrong-password' } $ownerSession) 401 "failed login $_"
}
Expect-Status (Send-Api '/auth/login' 'POST' @{ email = $badEmail; password = 'wrong-password' } $ownerSession) 429 'login rate limit'

Write-Output 'All management smoke checks passed.'
