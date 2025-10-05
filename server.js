const express = require('express');
const mysql = require('mysql2/promise');
const crypto = require('crypto'); // For SHA-256
const fs = require('fs');
const path = require('path');
const app = express();
const port = 3000;

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(require('express-fileupload')()); // Install with: npm install express-fileupload
app.use(express.static('public'));

const dbConfig = {
  host: 'localhost',
  user: 'root',
  password: '', // Confirm this matches your XAMPP MySQL password
  database: 'certificate_blockchain',
  port: 3306
};

let blockchain = [];

async function getConnection() {
  return await mysql.createConnection(dbConfig);
}

function computeHash(index, transactions, previous_hash, timestamp) {
  const data = `${index}${JSON.stringify(transactions)}${previous_hash}${timestamp}`;
  return crypto.createHash('sha256').update(data).digest('hex');
}

function computeCertificateHash(rollNo, studentName, certificateType, contactNo) {
  const dataToHash = `${rollNo}-${studentName}-${certificateType}-${contactNo}`;
  return crypto.createHash('sha256').update(dataToHash).digest('hex');
}

app.get('/blockchain', async (req, res) => {
  let connection;
  try {
    connection = await getConnection();
    const [rows] = await connection.execute('SELECT * FROM `blocks` ORDER BY `index` ASC');
    blockchain = rows.length > 0 ? rows.map(row => ({
      index: row.index,
      transactions: JSON.parse(row.transactions || '{}'),
      previous_hash: row.previous_hash,
      hash: row.hash,
      timestamp: row.created_at,
      rollNo: row.rollNo,
      studentName: row.studentName,
      contactNo: row.contactNo,
      certificateType: row.certificateType,
      file_path: row.file_path
    })) : [];
    console.log('Blockchain data fetched:', blockchain);
    await connection.end();
    res.json(blockchain);
  } catch (error) {
    console.error('Blockchain endpoint error:', error.message, error.stack);
    res.status(500).json({ error: 'Server error', details: error.message });
  }
});

app.post('/save', async (req, res) => {
  let connection;
  try {
    const { index, transactions, previous_hash } = req.body;
    if (!index || !transactions || !previous_hash) {
      return res.status(400).json({ error: 'Missing required fields' });
    }

    const transaction = transactions[0].split('#');
    if (transaction.length !== 6) { // Updated to 6 elements: rollNo, studentName, contactNo, certificateType, fieldHash, fileHash
      return res.status(400).json({ error: 'Invalid transaction format' });
    }
    const [rollNo, studentName, contactNo, certificateType, fieldHash, fileHash] = transaction;

    const computedSignature = computeCertificateHash(rollNo, studentName, certificateType, contactNo);
    if (fieldHash !== computedSignature) { // Compare computed hash with fieldHash
      return res.status(400).json({ error: 'Invalid digital signature' });
    }

    const timestamp = new Date().toISOString();
    const hash = computeHash(index, transactions, previous_hash, timestamp);
    connection = await getConnection();
    await connection.execute(
      'INSERT INTO `blocks` (`index`, `transactions`, `previous_hash`, `hash`, `created_at`, `rollNo`, `studentName`, `contactNo`, `certificateType`) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [index, JSON.stringify(transactions), previous_hash, hash, timestamp, rollNo, studentName, contactNo, certificateType]
    );
    console.log('Save successful, index:', index, 'hash:', hash);
    await connection.end();
    res.json({ status: 'success', hash });
  } catch (error) {
    console.error('Save endpoint error:', error.message, error.stack);
    res.status(500).json({ error: 'Server error', details: error.message });
  }
});

// Upload file and return filePath to be stored
app.post('/upload/file', async (req, res) => {
  const certificateFile = req.files ? req.files.certificate : null;
  let filePath = null;
  if (certificateFile) {
    const uploadDir = path.join(__dirname, 'uploads');
    if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });
    filePath = path.join(uploadDir, `${Date.now()}-${certificateFile.name.replace(/[^a-zA-Z0-9.-]/g, '_')}`);
    await fs.promises.writeFile(filePath, certificateFile.data);
  }
  res.json({ filePath });
});

// Verify certificate
app.post('/verify', async (req, res) => {
  let connection;
  try {
    const { rollNo, fieldHash, fileHash } = req.body;
    if (!rollNo || !fieldHash || !fileHash) {
      return res.status(400).send('Missing required data for verification.');
    }

    connection = await getConnection();
    const [rows] = await connection.execute(
      'SELECT * FROM blocks WHERE rollNo = ? ORDER BY index DESC LIMIT 1',
      [rollNo]
    );

    if (rows.length === 0) {
      return res.send('No certificate found for this roll number.');
    }

    const block = rows[0];
    const transaction = JSON.parse(block.transactions)[0].split('#');
    if (transaction.length !== 6) {
      return res.status(400).send('Invalid transaction format in blockchain.');
    }
    const [storedRollNo, storedStudentName, storedContactNo, storedCertificateType, storedFieldHash, storedFileHash] = transaction;

    if (fieldHash === storedFieldHash && fileHash === storedFileHash) {
      return res.send(`✅ Verification Successful via Blockchain ✅\n\n` +
                      `Details extracted from Blockchain after Validation:\n` +
                      `Roll No: ${storedRollNo}\n` +
                      `Student Name: ${storedStudentName}\n` +
                      `Contact No: ${storedContactNo}\n` +
                      `Certificate Type: ${storedCertificateType}\n` +
                      `Field Hash: ${storedFieldHash}\n` +
                      `File Hash: ${storedFileHash}\n`);
    } else {
      return res.send('❌ Verification failed: Data or file does not match.');
    }
  } catch (error) {
    console.error('Verify endpoint error:', error.message, error.stack);
    res.status(500).send('Server error during verification.');
  } finally {
    if (connection) await connection.end();
  }
});

app.listen(port, () => {
  console.log(`Server running at http://localhost:${port}`);
});