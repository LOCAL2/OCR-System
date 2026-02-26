// Debug script for Vite HMR issues
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

console.log('🔍 Vite Debug Script\n');

// 1. Check Node version
console.log('1️⃣ Node.js Version:');
console.log(`   ${process.version}`);
const nodeVersion = parseInt(process.version.slice(1).split('.')[0]);
console.log(`   ${nodeVersion >= 18 ? '✅' : '❌'} Required: >= 18.0.0\n`);

// 2. Check package.json
console.log('2️⃣ Checking package.json...');
const pkg = JSON.parse(fs.readFileSync('package.json', 'utf8'));
console.log(`   Vite: ${pkg.devDependencies.vite}`);
console.log(`   React Plugin SWC: ${pkg.devDependencies['@vitejs/plugin-react-swc'] || '❌ NOT FOUND'}`);
console.log(`   React Plugin: ${pkg.devDependencies['@vitejs/plugin-react'] || 'not installed'}`);
console.log(`   React: ${pkg.dependencies.react}`);
console.log(`   React DOM: ${pkg.dependencies['react-dom']}\n`);

// 3. Check vite.config.ts
console.log('3️⃣ Checking vite.config.ts...');
const viteConfig = fs.readFileSync('vite.config.ts', 'utf8');
console.log('   Content:');
viteConfig.split('\n').forEach(line => {
  console.log(`   ${line}`);
});
console.log('');

// Check for mismatches
if (viteConfig.includes('@vitejs/plugin-react-swc') && !pkg.devDependencies['@vitejs/plugin-react-swc']) {
  console.log('   ❌ ERROR: Config imports @vitejs/plugin-react-swc but it\'s NOT installed!\n');
}
if (viteConfig.includes('@vitejs/plugin-react') && !viteConfig.includes('swc') && !pkg.devDependencies['@vitejs/plugin-react']) {
  console.log('   ❌ ERROR: Config imports @vitejs/plugin-react but it\'s NOT installed!\n');
}

// 4. Check for cache directories
console.log('4️⃣ Checking cache directories...');
const cacheDirs = [
  'node_modules/.vite',
  '.vite',
  'dist'
];

let cacheExists = false;
cacheDirs.forEach(dir => {
  const exists = fs.existsSync(dir);
  if (exists) cacheExists = true;
  console.log(`   ${dir}: ${exists ? '❌ EXISTS (should be deleted)' : '✅ NOT FOUND'}`);
});
console.log('');

// 5. Check installed packages
console.log('5️⃣ Checking installed packages in node_modules...');
const nodeModules = 'node_modules';
const requiredPackages = [
  'vite',
  '@vitejs/plugin-react-swc',
  'react',
  'react-dom'
];

let missingPackages = [];
requiredPackages.forEach(pkgName => {
  const pkgPath = path.join(nodeModules, pkgName);
  const exists = fs.existsSync(pkgPath);
  if (exists) {
    try {
      const pkgJson = JSON.parse(fs.readFileSync(path.join(pkgPath, 'package.json'), 'utf8'));
      console.log(`   ✅ ${pkgName}: v${pkgJson.version}`);
    } catch (e) {
      console.log(`   ⚠️  ${pkgName}: installed but can't read version`);
    }
  } else {
    console.log(`   ❌ ${pkgName}: NOT INSTALLED`);
    missingPackages.push(pkgName);
  }
});
console.log('');

// 6. Check for lock files
console.log('6️⃣ Checking lock files...');
const lockFiles = ['package-lock.json', 'yarn.lock', 'pnpm-lock.yaml', 'bun.lockb'];
let foundLockFile = false;
lockFiles.forEach(file => {
  const exists = fs.existsSync(file);
  if (exists) {
    console.log(`   ✅ ${file} found`);
    foundLockFile = true;
  }
});
if (!foundLockFile) {
  console.log('   ⚠️  No lock file found');
}
console.log('');

// 7. Check main entry files
console.log('7️⃣ Checking entry files...');
const entryFiles = [
  'index.html',
  'src/main.tsx',
  'src/App.tsx',
  'src/index.css'
];

entryFiles.forEach(file => {
  const exists = fs.existsSync(file);
  console.log(`   ${file}: ${exists ? '✅ EXISTS' : '❌ NOT FOUND'}`);
});
console.log('');

// 8. Check index.html for correct script tag
console.log('8️⃣ Checking index.html...');
const indexHtml = fs.readFileSync('index.html', 'utf8');
if (indexHtml.includes('src/main.tsx')) {
  console.log('   ✅ Correct script tag: src/main.tsx');
} else if (indexHtml.includes('src/main.ts')) {
  console.log('   ⚠️  Found src/main.ts (should be main.tsx)');
} else {
  console.log('   ❌ No main script tag found!');
}
console.log('');

// 9. Diagnosis
console.log('═══════════════════════════════════════════════════════\n');
console.log('📋 DIAGNOSIS:\n');

let hasErrors = false;

if (missingPackages.length > 0) {
  console.log('❌ CRITICAL: Missing packages!');
  console.log(`   Missing: ${missingPackages.join(', ')}\n`);
  hasErrors = true;
}

if (viteConfig.includes('@vitejs/plugin-react-swc') && !pkg.devDependencies['@vitejs/plugin-react-swc']) {
  console.log('❌ CRITICAL: Config/Package mismatch!');
  console.log('   vite.config.ts imports @vitejs/plugin-react-swc');
  console.log('   but package.json doesn\'t have it installed!\n');
  hasErrors = true;
}

if (cacheExists) {
  console.log('⚠️  WARNING: Cache directories exist!');
  console.log('   This can cause HMR issues.\n');
}

if (!hasErrors) {
  console.log('✅ All packages and config look correct!\n');
  console.log('   The issue is likely browser cache.\n');
}

// 10. Solution Steps
console.log('═══════════════════════════════════════════════════════\n');
console.log('🔧 SOLUTION STEPS:\n');

if (missingPackages.length > 0) {
  console.log('Step 1: Install missing packages');
  console.log('   npm install\n');
}

if (cacheExists) {
  console.log('Step 2: Clear all caches');
  console.log('   Windows: Remove-Item -Recurse -Force node_modules\\.vite,.vite,dist');
  console.log('   Linux/Mac: rm -rf node_modules/.vite .vite dist\n');
}

console.log('Step 3: Stop all Node/Vite processes');
console.log('   Press Ctrl+C in terminal\n');

console.log('Step 4: Start dev server');
console.log('   npm run dev\n');

console.log('Step 5: Fix browser cache (MOST IMPORTANT!)');
console.log('   a) Close ALL browser windows completely');
console.log('   b) Open NEW browser window');
console.log('   c) Go to http://localhost:5173');
console.log('   d) Press Ctrl+Shift+R (hard refresh)');
console.log('   e) Or open DevTools (F12) → Application → Clear storage\n');

console.log('Step 6: If still not working, try Incognito/Private mode\n');

console.log('═══════════════════════════════════════════════════════\n');
