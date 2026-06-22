#!/usr/bin/env node

import { spawn } from 'child_process';
import { v2 as cloudinary } from 'cloudinary';
import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';
import os from 'os';
import readline from 'readline';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Optional: extract zip to temp dir. Returns extract dir path or null.
async function extractZipIfRequested() {
  const args = process.argv.slice(2).filter((a) => !a.startsWith('-'));
  const zipPath = args[0];
  if (!zipPath || !zipPath.toLowerCase().endsWith('.zip')) return null;
  const absZip = path.isAbsolute(zipPath) ? zipPath : path.join(process.cwd(), zipPath);
  if (!fs.existsSync(absZip)) {
    console.error(`✗ Zip file not found: ${absZip}`);
    process.exit(1);
  }
  const extractDir = path.join(os.tmpdir(), `email-process-${Date.now()}`);
  fs.mkdirSync(extractDir, { recursive: true });
  const extract = (await import('extract-zip')).default;
  await extract(absZip, { dir: extractDir });
  // Copy .env and tokens from project dir so Constant Contact step can find them
  const cwd = process.cwd();
  if (fs.existsSync(path.join(cwd, '.env'))) {
    fs.copyFileSync(path.join(cwd, '.env'), path.join(extractDir, '.env'));
  }
  if (fs.existsSync(path.join(cwd, '.constant-contact-tokens.json'))) {
    fs.copyFileSync(path.join(cwd, '.constant-contact-tokens.json'), path.join(extractDir, '.constant-contact-tokens.json'));
  }
  return extractDir;
}

// Get config file path in user's home directory
const homeDir = os.homedir();
const configDir = path.join(homeDir, '.cloudinary-email-processor');
const configFile = path.join(configDir, 'config.json');

// Load credentials from multiple sources (priority order):
// 1. Global config file (~/.cloudinary-email-processor/config.json)
// 2. .env file in current directory
// 3. Environment variables
function loadCredentials() {
  let cloudName, apiKey, apiSecret;
  
  // Try global config file first
  if (fs.existsSync(configFile)) {
    try {
      const config = JSON.parse(fs.readFileSync(configFile, 'utf8'));
      cloudName = config.CLOUDINARY_CLOUD_NAME?.trim();
      apiKey = config.CLOUDINARY_API_KEY?.trim();
      apiSecret = config.CLOUDINARY_API_SECRET?.trim();
      if (cloudName && apiKey && apiSecret) {
        return { cloudName, apiKey, apiSecret, source: 'global config' };
      }
    } catch (error) {
      // Config file exists but is invalid, continue to next source
    }
  }
  
  // Try .env in current directory
  dotenv.config();
  cloudName = process.env.CLOUDINARY_CLOUD_NAME?.trim();
  apiKey = process.env.CLOUDINARY_API_KEY?.trim();
  apiSecret = process.env.CLOUDINARY_API_SECRET?.trim();
  if (cloudName && apiKey && apiSecret) {
    return { cloudName, apiKey, apiSecret, source: 'local .env' };
  }
  
  // Try environment variables
  cloudName = process.env.CLOUDINARY_CLOUD_NAME?.trim();
  apiKey = process.env.CLOUDINARY_API_KEY?.trim();
  apiSecret = process.env.CLOUDINARY_API_SECRET?.trim();
  if (cloudName && apiKey && apiSecret) {
    return { cloudName, apiKey, apiSecret, source: 'environment variables' };
  }
  
  return { cloudName: null, apiKey: null, apiSecret: null, source: null };
}

// Load credentials
const { cloudName, apiKey, apiSecret, source } = loadCredentials();

// Configure Cloudinary
cloudinary.config({
  cloud_name: cloudName,
  api_key: apiKey,
  api_secret: apiSecret
});

// Upload a single image
async function uploadImage(filePath, fileName) {
  try {
    console.log(`Uploading ${fileName}...`);
    
    const result = await cloudinary.uploader.upload(filePath, {
      folder: 'role-announcement-email',
      use_filename: true,
      unique_filename: false,
      overwrite: false,
      resource_type: 'auto'
    });
    
    console.log(`✓ ${fileName} uploaded successfully!`);
    
    return {
      fileName,
      url: result.secure_url,
      publicId: result.public_id
    };
  } catch (error) {
    console.error(`✗ Error uploading ${fileName}:`, error.message);
    return null;
  }
}

// Update email.html with Cloudinary URLs
function updateEmailHtml(imageMap, emailHtmlPath, { insertTrackingImage = true } = {}) {
  if (!fs.existsSync(emailHtmlPath)) {
    console.error(`✗ Error: email.html not found at ${emailHtmlPath}`);
    return false;
  }

  let htmlContent = fs.readFileSync(emailHtmlPath, 'utf8');

  // Constant Contact only — Brevo handles tracking when the campaign is sent
  if (insertTrackingImage && !htmlContent.includes('[[trackingImage]]')) {
    htmlContent = htmlContent.replace(
      /<head>(\s*)<meta/,
      '<head>$1[[trackingImage]]<meta'
    );
  }
  
  // Replace all local image paths with Cloudinary URLs
  for (const [fileName, url] of Object.entries(imageMap)) {
    // Replace in preload links
    const preloadPattern = new RegExp(`href="images/${fileName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"`, 'g');
    htmlContent = htmlContent.replace(preloadPattern, `href="${url}"`);
    
    // Replace in img src attributes
    const imgPattern = new RegExp(`src="images/${fileName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"`, 'g');
    htmlContent = htmlContent.replace(imgPattern, `src="${url}"`);
  }
  
  fs.writeFileSync(emailHtmlPath, htmlContent, 'utf8');
  console.log('✓ email.html updated with Cloudinary URLs');
  return true;
}

// Setup function to configure credentials
function setup() {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
  });
  
  console.log('🔧 Cloudinary Email Processor Setup\n');
  console.log('This will save your credentials to:');
  console.log(`  ${configFile}\n`);
  console.log('Get your credentials from: https://cloudinary.com/console\n');
  
  return new Promise((resolve) => {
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
          resolve();
        });
      });
    });
  });
}

// Main function
async function main() {
  // Check for setup flag
  if (process.argv.includes('--setup') || process.argv.includes('-s')) {
    setup().then(() => {
      process.exit(0);
    }).catch((error) => {
      console.error('Setup error:', error);
      process.exit(1);
    });
    return;
  }

  const useConstantContact =
    process.argv.includes('--constant-contact') || process.argv.includes('--cc');
  const useBrevo = !useConstantContact;
  const cwd = process.cwd();
  let workDir = cwd;
  const zipArg = process.argv.slice(2).filter((a) => !a.startsWith('-'))[0];
  if (zipArg && zipArg.toLowerCase().endsWith('.zip')) {
    console.log('📧 Processing from zip file...\n');
    workDir = await extractZipIfRequested();
    if (!workDir) process.exit(1);
    console.log(`Extracted to: ${workDir}\n`);
  } else {
    console.log('📧 Processing email template...\n');
  }

  const imagesDir = path.join(workDir, 'images');
  const emailHtmlPath = path.join(workDir, 'email.html');
  console.log(`Working directory: ${workDir}\n`);

  // Check if credentials are set
  if (!cloudName || !apiKey || !apiSecret) {
    console.error('✗ Error: Cloudinary credentials not found!');
    console.error('\nPlease configure your credentials using one of these methods:');
    console.error('\n1. Run setup command (recommended):');
    console.error('   process-email --setup');
    console.error('\n2. Create global config file:');
    console.error(`   mkdir -p ${configDir}`);
    console.error(`   echo \'{"CLOUDINARY_CLOUD_NAME":"your_cloud_name","CLOUDINARY_API_KEY":"your_api_key","CLOUDINARY_API_SECRET":"your_api_secret"}\' > ${configFile}`);
    console.error('\n3. Create .env file in current directory');
    console.error('4. Set environment variables');
    process.exit(1);
  }

  // Validate credentials
  console.log('Cloudinary Configuration:');
  console.log(`  Source: ${source}`);
  console.log(`  Cloud Name: ${cloudName}`);
  console.log(`  API Key: ${apiKey.substring(0, 8)}...`);
  console.log(`  API Secret: ${apiSecret.substring(0, 8)}...`);
  console.log('');

  // Test credentials
  try {
    console.log('Testing credentials...');
    await cloudinary.api.ping();
    console.log('✓ Credentials validated successfully!\n');
  } catch (error) {
    console.error('✗ Credential validation failed!');
    console.error(`  Error: ${error.message}`);
    process.exit(1);
  }

  // Check if images directory exists
  if (!fs.existsSync(imagesDir)) {
    console.error(`✗ Error: Images directory not found at ${imagesDir}`);
    process.exit(1);
  }

  // Get all image files
  const files = fs.readdirSync(imagesDir).filter(file => {
    const ext = path.extname(file).toLowerCase();
    return ['.jpg', '.jpeg', '.png', '.gif', '.webp', '.svg'].includes(ext);
  });

  if (files.length === 0) {
    console.log('No image files found in the images directory.');
    process.exit(0);
  }

  console.log(`Found ${files.length} image(s) to upload...\n`);

  // Upload images and build mapping
  const imageMap = {};
  const results = [];
  
  for (const file of files) {
    const filePath = path.join(imagesDir, file);
    const result = await uploadImage(filePath, file);
    if (result) {
      results.push(result);
      imageMap[result.fileName] = result.url;
    }
    console.log('');
  }

  // Summary
  console.log('\n=== Upload Summary ===');
  console.log(`Successfully uploaded: ${results.length}/${files.length} images\n`);

  if (results.length > 0) {
    // Update email.html
    console.log('Updating email.html...');
    const updated = updateEmailHtml(imageMap, emailHtmlPath, { insertTrackingImage: !useBrevo });
    
    if (!updated) {
      console.error('\n⚠️  Images uploaded but email.html could not be updated.');
      process.exit(1);
    }

    console.log('Uploaded images:');
    results.forEach(result => {
      console.log(`  - ${result.fileName}`);
      console.log(`    URL: ${result.url}`);
    });

    const platform = useBrevo ? 'Brevo' : 'Constant Contact';
    const campaignScript = path.join(
      __dirname,
      useBrevo ? 'brevo-campaign.js' : 'constant-contact-campaign.js'
    );
    if (!fs.existsSync(campaignScript)) {
      console.log(`\n(Skipping ${platform}: ${path.basename(campaignScript)} not found.)`);
      console.log('\n✅ Done: Cloudinary + email.html updated.\n');
      return;
    }

    if (useBrevo && zipArg) {
      const campaignBaseName = path.basename(zipArg, path.extname(zipArg)).trim();
      process.env.BREVO_CAMPAIGN_NAME = campaignBaseName;
    }

    console.log(`\n--- Creating campaign in ${platform} ---\n`);
    await new Promise((resolve, reject) => {
      const child = spawn('node', [campaignScript], {
        stdio: 'inherit',
        cwd: workDir,
        env: { ...process.env },
      });
      child.on('close', (code) => {
        if (code !== 0) reject(new Error(`${platform} campaign step exited with ${code}`));
        else resolve();
      });
      child.on('error', reject);
    });

    console.log(`\n✅ Full pipeline complete: Cloudinary → email.html → ${platform}.\n`);
  } else {
    console.error('\n✗ No images were uploaded successfully.');
    process.exit(1);
  }
}

// Run the script
main().catch(error => {
  console.error('Fatal error:', error);
  process.exit(1);
});
