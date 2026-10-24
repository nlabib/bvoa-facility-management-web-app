#!/usr/bin/env bash

set -euo pipefail

echo "Setting up development environment..."

# Check for Homebrew
if ! command -v brew &> /dev/null; then
    echo "Homebrew is not installed."
    echo "Install it from https://brew.sh"
    exit 1
fi

# Check for Java 21
if ! /usr/libexec/java_home -v 21 &> /dev/null; then
    echo "Installing Java 21..."
    brew install openjdk@21

    sudo ln -sfn \
        "$(brew --prefix)/opt/openjdk@21/libexec/openjdk.jdk" \
        /Library/Java/JavaVirtualMachines/openjdk-21.jdk
fi

export JAVA_HOME=$(/usr/libexec/java_home -v 21)
export PATH="$JAVA_HOME/bin:$PATH"

# Check for Node.js and npm
if ! command -v node &> /dev/null || ! command -v npm &> /dev/null; then
    echo "Installing Node.js..."
    brew install node
fi

# Install frontend dependencies
echo "Installing frontend dependencies..."
(
    cd frontend
    npm ci
)

# Install backend dependencies and compile
echo "Installing backend dependencies..."
(
    cd backend
    chmod +x mvnw
    ./mvnw clean compile
)

echo "Development environment setup complete!"