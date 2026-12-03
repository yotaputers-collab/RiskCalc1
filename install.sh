#!/bin/bash
cd "$(dirname "$0")"
echo "Installing dependencies..."
npm install --reporter=silent
echo "Installation complete!"