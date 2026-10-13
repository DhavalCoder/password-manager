const fs = require('fs');
const path = require('path');
const os = require('os');

const categories = ['Work', 'Personal', 'Finance', 'Social', 'Development'];
let csv = 'Title,Username,Password,URL,Notes,Category\n';

for (let i = 1; i <= 200; i++) {
  const cat = categories[Math.floor(Math.random() * categories.length)];
  const title = `Test Site ${i}`;
  const username = `user${i}@example.com`;
  const password = `Pass${Math.random().toString(36).slice(-8)}!`;
  const url = `https://site${i}.com`;
  const notes = `Automated test note ${i}`;
  
  csv += `${title},${username},${password},${url},${notes},${cat}\n`;
}

const outPath = path.join(os.homedir(), 'Downloads', 'test_vault_import.csv');
fs.writeFileSync(outPath, csv);
console.log('Successfully generated 200 passwords at:', outPath);
