#!/usr/bin/env node

import fs from 'fs';
import path from 'path';
import os from 'os';
import readline from 'readline';

const homeDir = os.homedir();
const configDir = path.join(homeDir, '.cloudinary-email-processor');
const configFile = path.join(configDir, 'config.json');

console.log('🔧 Cloudinary Email Processor Setup\n');
console.log('This will save your credentials to:');
console.log(`  ${configFile}\n`);
console.log('Get your credentials from: https://cloudinary.com/console\n');

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout
});

rl.question('Cloudinary Cloud Name: ', (cloudName) => {
  rl.question('Cloudinary API Key: ', (apiKey) => {
    rl.question('Cloudinary API Secret: ', (apiSecret) => {
      rl.close();
      
      // Create config directory if it doesn't exist
      if (!fs.existsSync(configDir)) {
        fs.mkdirSync(configDir, { recursive: true });
        // Set permissions to 700 (only owner can read/write)
        fs.chmodSync(configDir, 0o700);
      }
      
      // Save config
      const config = {
        CLOUDINARY_CLOUD_NAME: cloudName.trim(),
        CLOUDINARY_API_KEY: apiKey.trim(),
        CLOUDINARY_API_SECRET: apiSecret.trim()
      };
      
      fs.writeFileSync(configFile, JSON.stringify(config, null, 2));
      // Set permissions to 600 (only owner can read/write)
      fs.chmodSync(configFile, 0o600);
      
      console.log(`\n✅ Configuration saved to ${configFile}`);
      console.log('You can now run "process-email" from any directory!\n');
    });
  });
});
