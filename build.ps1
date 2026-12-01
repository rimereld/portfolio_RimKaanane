# Windows version of build.sh
$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot
Push-Location frontend; npm ci; npx ng build; Pop-Location
$static = "backend/src/main/resources/static"
if (Test-Path $static) { Remove-Item -Recurse -Force $static }
New-Item -ItemType Directory -Force $static | Out-Null
Copy-Item -Recurse "frontend/dist/frontend/browser/*" $static
Push-Location backend; mvn -q -DskipTests package; Pop-Location
Write-Host "Done: java -jar backend/target/portfolio-1.0.0.jar  ->  http://localhost:8080"
