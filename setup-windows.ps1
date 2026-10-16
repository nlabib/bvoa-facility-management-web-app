
$ErrorActionPreference = "Stop"

Set-Location $PSScriptRoot

Write-Host "Setting up development environment..."

# Check if WinGet is installed
if (-not (Get-Command winget -ErrorAction SilentlyContinue)) {
    Write-Host "WinGet is required to install missing tools."
    Write-Host "Install or update App Installer from the Microsoft Store."
    exit 1
}

# Check Java 21
$javaInstalled = $false

if (Get-Command java -ErrorAction SilentlyContinue) {
    $javaVersion = (& java -version 2>&1 | Out-String)

    if ($javaVersion -match 'version "21\.|openjdk 21\.') {
        $javaInstalled = $true
    }
}

if (-not $javaInstalled) {
    Write-Host "Installing Java 21..."

    winget install --id EclipseAdoptium.Temurin.21.JDK `
        --exact --accept-package-agreements `
        --accept-source-agreements

    if ($LASTEXITCODE -ne 0) {
        throw "Java installation failed."
    }

    Write-Host "Java 21 installed. Restart PowerShell and run setup.ps1 again."
    exit 0
}

# Check Node.js and npm
if (
    -not (Get-Command node -ErrorAction SilentlyContinue) -or
    -not (Get-Command npm -ErrorAction SilentlyContinue)
) {
    Write-Host "Installing Node.js LTS..."

    winget install --id OpenJS.NodeJS.LTS `
        --exact --accept-package-agreements `
        --accept-source-agreements

    if ($LASTEXITCODE -ne 0) {
        throw "Node.js installation failed."
    }

    Write-Host "Node.js installed. Restart PowerShell and run setup.ps1 again."
    exit 0
}

# Verify versions
Write-Host "Java version:"
java -version

Write-Host "Node version:"
node --version

Write-Host "npm version:"
npm --version

# Install frontend dependencies
Write-Host "Installing frontend dependencies..."

Push-Location frontend
try {
    npm.cmd ci

    if ($LASTEXITCODE -ne 0) {
        throw "Frontend dependency installation failed."
    }
}
finally {
    Pop-Location
}

# Install backend dependencies and compile
Write-Host "Installing backend dependencies..."

Push-Location backend
try {
    .\mvnw.cmd clean compile

    if ($LASTEXITCODE -ne 0) {
        throw "Backend compilation failed."
    }
}
finally {
    Pop-Location
}

Write-Host "Development environment setup complete!"
