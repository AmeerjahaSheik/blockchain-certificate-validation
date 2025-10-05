// --- Utility: Use browser's crypto API for SHA256 ---
async function sha256(buffer) {
  const hashBuffer = await crypto.subtle.digest('SHA-256', buffer);
  return Array.from(new Uint8Array(hashBuffer))
    .map(b => b.toString(16).padStart(2, '0'))
    .join('');
}

// --- Blockchain variable ---
let blockchain = [];

// --- Load blockchain from backend ---
async function loadBlockchain() {
  try {
    const response = await fetch('http://localhost:3000/blockchain');
    if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);
    blockchain = await response.json();
    console.log('Blockchain loaded:', blockchain);
  } catch (err) {
    console.error('Load blockchain error:', err);
    document.getElementById('output').value += `❌ Error loading blockchain: ${err.message}\n`;
  }
}

// --- Save Certificate ---
window.saveCertificate = async function() {
  const rollNo = document.getElementById('rollNo').value.trim();
  const studentName = document.getElementById('studentName').value.trim();
  const contactNo = document.getElementById('contactNo').value.trim();
  const certificateType = document.getElementById('certificateType').value.trim();
  const fileInput = document.getElementById('saveFile');
  const output = document.getElementById('output');

  if (!rollNo || !studentName || !contactNo || !certificateType) {
    output.value = 'Please enter Roll No, Student Name, Contact No, and Certificate Type\n';
    return;
  }

  if (!fileInput.files[0]) {
    output.value = 'Please upload a certificate file.\n';
    return;
  }

  const dataToHash = `${rollNo}-${studentName}-${certificateType}-${contactNo}`;
  const encoder = new TextEncoder();
  const data = encoder.encode(dataToHash);
  const fieldHash = await sha256(data);

  // Hash the file content
  const fileBuffer = await fileInput.files[0].arrayBuffer();
  const fileHash = await sha256(new Uint8Array(fileBuffer));

  try {
    const index = blockchain.length + 1;
    const previous_hash = blockchain.length ? blockchain[blockchain.length - 1].hash : '0';
    output.value = `Attempting to save certificate...\n`;

    const dataForBlockchain = `${rollNo}#${studentName}#${contactNo}#${certificateType}#${fieldHash}#${fileHash}`;
    const response = await fetch('http://localhost:3000/save', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ index, transactions: [dataForBlockchain], previous_hash })
    });

    if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);
    const result = await response.json();
    if (!result.hash) throw new Error('No hash returned from server');
    const hash = result.hash;

    let filePath = null;
    if (fileInput.files[0]) {
      const formData = new FormData();
      formData.append('certificate', fileInput.files[0]);
      const fileResponse = await fetch('/upload/file', {
        method: 'POST',
        body: formData
      });
      if (!fileResponse.ok) throw new Error(`File upload failed: ${fileResponse.status}`);
      const fileResult = await fileResponse.json();
      filePath = fileResult.filePath || null;
    }

    const fullOutput = `Attempting to save certificate...\n` +
                      `Blockchain Previous Hash: ${previous_hash}\n` +
                      `Block No: ${index}\n` +
                      `Current Hash: ${hash}\n` +
                      `Field Hash: ${fieldHash}\n` +
                      `File Hash: ${fileHash}\n` +
                      (filePath ? `File stored at: ${filePath}\n` : '') +
                      '\n';
    output.value = fullOutput;
    await loadBlockchain();
  } catch (err) {
    output.value += `❌ Error: ${err.message}\n`;
    console.error('Save error:', err);
  }
};

// --- Verify Certificate ---
window.verifyCertificate = async function() {
  const rollNo = document.getElementById('rollNo').value.trim();
  const studentName = document.getElementById('studentName').value.trim();
  const contactNo = document.getElementById('contactNo').value.trim();
  const certificateType = document.getElementById('certificateType').value.trim();
  const fileInput = document.getElementById('verifyFile');
  const output = document.getElementById('output');

  if (!rollNo || !studentName || !contactNo || !certificateType) {
    output.value = 'Please enter Roll No, Student Name, Contact No, and Certificate Type\n';
    return;
  }

  if (!fileInput.files[0]) {
    output.value = 'Please upload a certificate file to verify.\n';
    return;
  }

  const dataToHash = `${rollNo}-${studentName}-${certificateType}-${contactNo}`;
  const encoder = new TextEncoder();
  const data = encoder.encode(dataToHash);
  const fieldHash = await sha256(data);

  // Hash the file content for verification
  const fileBuffer = await fileInput.files[0].arrayBuffer();
  const fileHash = await sha256(new Uint8Array(fileBuffer));

  try {
    console.log('Verifying with fieldHash:', fieldHash, 'fileHash:', fileHash);
    let found = false;

    for (let block of blockchain) {
      const data = block.transactions[0];
      const arr = data.split('#');
      if (arr.length === 6 && arr[4] === fieldHash && arr[5] === fileHash) { // Compare both hashes
        output.value = `✅ Verification Successful via Blockchain ✅\n\n` +
                      `Details extracted from Blockchain after Validation:\n` +
                      `Roll No: ${arr[0]}\n` +
                      `Student Name: ${arr[1]}\n` +
                      `Contact No: ${arr[2]}\n` +
                      `Certificate Type: ${arr[3]}\n` +
                      `Field Hash: ${arr[4]}\n` +
                      `File Hash: ${arr[5]}\n`;
        found = true;
        break;
      }
    }
    if (!found) {
      output.value = '❌ Verification failed: Certificate may be invalid or modified\n';
    }
  } catch (err) {
    output.value += `❌ Error: ${err.message}\n`;
    console.error('Verify error:', err);
  }
};

document.addEventListener('DOMContentLoaded', async () => {
  await loadBlockchain();
  document.getElementById('saveCertificateButton').addEventListener('click', window.saveCertificate);
  document.getElementById('verifyCertificateButton').addEventListener('click', window.verifyCertificate);
});