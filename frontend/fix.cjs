
const fs = require('fs');
const files = ['src/pages/Dashboard.tsx', 'src/pages/Login.tsx', 'src/components/CredentialForm.tsx'];
for (const file of files) {
  let content = fs.readFileSync(file, 'utf8');
  content = content.replace(/[^\x00-\x7F]/g, '*');
  fs.writeFileSync(file, content, 'utf8');
}

