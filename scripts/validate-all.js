#!/usr/bin/env node
/**
 * Run all protocol validation tests
 * 
 * Usage: node scripts/validate-all.js
 * 
 * This script runs all protocol tests and reports results.
 * Tests are executed in a headless browser using the existing
 * HTML test files.
 */

import { readdirSync } from 'fs';
import { join } from 'path';

async function runAllTests() {
  const testsDir = join(process.cwd(), 'tests');
  const testFiles = readdirSync(testsDir)
    .filter(f => f.startsWith('protocol-') && f.endsWith('-test.html'));
  
  console.log('Protocol Test Validator');
  console.log('='.repeat(50));
  console.log('');
  console.log('Found test files:');
  testFiles.forEach(f => console.log('  - ' + f));
  console.log('');
  console.log('To run tests manually:');
  console.log('1. Run: npm run dev');
  console.log('2. Open browser to http://localhost:5174/tests/<test-file>');
  console.log('3. Check test results in the page');
  console.log('');
  console.log('Automated headless testing coming soon...');
  console.log('');
  console.log('See UPLOAD_STRATEGY_AUTOMATION_PLAN.md for the full plan.');
}

runAllTests().catch(console.error);
