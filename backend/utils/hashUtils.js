/**
 * Hash Utilities for Document Audit Trail
 *
 * Provides SHA-256 hashing for PDF documents to ensure:
 * 1. Document integrity verification
 * 2. Proof of original document state
 * 3. Proof of signed document state
 * 4. Detection of tampering
 *
 * The audit trail stores:
 * - Original PDF hash before signing
 * - Signed PDF hash after processing
 * - These can be compared to verify document authenticity
 */

const crypto = require('crypto');
const fs = require('fs');

/**
 * Calculate SHA-256 hash of a buffer
 *
 * @param {Buffer} buffer - Data to hash
 * @returns {string} - Hex-encoded SHA-256 hash
 */
function calculateHash(buffer) {
  return crypto.createHash('sha256').update(buffer).digest('hex');
}

/**
 * Calculate SHA-256 hash of a file
 *
 * @param {string} filePath - Path to file
 * @returns {Promise<string>} - Hex-encoded SHA-256 hash
 */
async function calculateFileHash(filePath) {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash('sha256');
    const stream = fs.createReadStream(filePath);

    stream.on('data', (data) => hash.update(data));
    stream.on('end', () => resolve(hash.digest('hex')));
    stream.on('error', reject);
  });
}

/**
 * Verify a buffer matches an expected hash
 *
 * @param {Buffer} buffer - Data to verify
 * @param {string} expectedHash - Expected SHA-256 hash
 * @returns {boolean} - True if hash matches
 */
function verifyHash(buffer, expectedHash) {
  const actualHash = calculateHash(buffer);
  return actualHash === expectedHash;
}

/**
 * Create a document integrity record
 *
 * @param {Buffer} originalPdf - Original PDF buffer
 * @param {Buffer} signedPdf - Signed PDF buffer
 * @returns {Object} - Integrity record with both hashes
 */
function createIntegrityRecord(originalPdf, signedPdf) {
  return {
    originalHash: calculateHash(originalPdf),
    signedHash: signedPdf ? calculateHash(signedPdf) : null,
    algorithm: 'SHA-256',
    createdAt: new Date().toISOString(),
  };
}

/**
 * Generate a unique document ID
 *
 * @returns {string} - Unique document identifier
 */
function generateDocumentId() {
  return `doc_${Date.now()}_${crypto.randomBytes(8).toString('hex')}`;
}

/**
 * Create a signature timestamp
 * Returns ISO timestamp with millisecond precision
 *
 * @returns {string} - ISO timestamp
 */
function createTimestamp() {
  return new Date().toISOString();
}

/**
 * Verify document chain of custody
 * Checks if the signed document was derived from the original
 *
 * @param {Object} record - Document record from database
 * @param {Buffer} currentPdf - Current PDF to verify
 * @returns {Object} - Verification result
 */
function verifyDocumentIntegrity(record, currentPdf) {
  const currentHash = calculateHash(currentPdf);

  const result = {
    isValid: false,
    matchesOriginal: currentHash === record.originalPdf?.hash,
    matchesSigned: currentHash === record.signedPdf?.hash,
    currentHash,
    expectedOriginalHash: record.originalPdf?.hash,
    expectedSignedHash: record.signedPdf?.hash,
    verifiedAt: createTimestamp(),
  };

  result.isValid = result.matchesOriginal || result.matchesSigned;

  return result;
}

module.exports = {
  calculateHash,
  calculateFileHash,
  verifyHash,
  createIntegrityRecord,
  generateDocumentId,
  createTimestamp,
  verifyDocumentIntegrity,
};
