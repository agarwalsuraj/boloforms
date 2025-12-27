/**
 * Document Model for MongoDB
 *
 * Stores document metadata and audit trail information including:
 * - Original PDF hash (SHA-256)
 * - Signed PDF hash (SHA-256)
 * - Field placements
 * - Signing history
 */

const mongoose = require('mongoose');

// Field schema for storing field placement data
const fieldSchema = new mongoose.Schema({
  id: { type: String, required: true },
  type: {
    type: String,
    enum: ['signature', 'text', 'image', 'date', 'radio'],
    required: true,
  },
  pageNumber: { type: Number, required: true, default: 1 },

  // Normalized position (percentages) - screen independent
  position: {
    xPercent: { type: Number, required: true },
    yPercent: { type: Number, required: true },
    widthPercent: { type: Number, required: true },
    heightPercent: { type: Number, required: true },
  },

  // PDF coordinates (points from bottom-left)
  pdfCoordinates: {
    x: { type: Number, required: true },
    y: { type: Number, required: true },
    width: { type: Number, required: true },
    height: { type: Number, required: true },
  },

  // Field value (text, base64 image, date string, boolean)
  value: { type: mongoose.Schema.Types.Mixed },
});

// Main document schema
const documentSchema = new mongoose.Schema(
  {
    documentId: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },

    // Original PDF information
    originalPdf: {
      filename: String,
      url: String,
      hash: { type: String, required: true }, // SHA-256 of original
      uploadedAt: { type: Date, default: Date.now },
    },

    // Signed PDF information
    signedPdf: {
      filename: String,
      url: String,
      hash: String, // SHA-256 of signed version
      signedAt: Date,
    },

    // Fields placed on the document
    fields: [fieldSchema],

    // Audit trail
    auditTrail: [
      {
        action: {
          type: String,
          enum: ['created', 'fields_added', 'signed', 'downloaded', 'viewed'],
        },
        timestamp: { type: Date, default: Date.now },
        details: mongoose.Schema.Types.Mixed,
        ipAddress: String,
        userAgent: String,
      },
    ],

    // Document status
    status: {
      type: String,
      enum: ['draft', 'pending_signature', 'signed', 'completed'],
      default: 'draft',
    },

    // Metadata
    metadata: {
      pdfWidth: Number, // PDF width in points
      pdfHeight: Number, // PDF height in points
      pageCount: Number,
    },
  },
  {
    timestamps: true, // Adds createdAt and updatedAt
  }
);

// Index for efficient queries
documentSchema.index({ 'originalPdf.hash': 1 });
documentSchema.index({ status: 1 });
documentSchema.index({ createdAt: -1 });

// Method to add audit trail entry
documentSchema.methods.addAuditEntry = function (action, details, req) {
  this.auditTrail.push({
    action,
    details,
    timestamp: new Date(),
    ipAddress: req?.ip || 'unknown',
    userAgent: req?.get('User-Agent') || 'unknown',
  });
};

// Static method to find by original hash
documentSchema.statics.findByOriginalHash = function (hash) {
  return this.findOne({ 'originalPdf.hash': hash });
};

// Virtual for verification status
documentSchema.virtual('isVerified').get(function () {
  return !!(this.originalPdf?.hash && this.signedPdf?.hash);
});

const Document = mongoose.model('Document', documentSchema);

module.exports = Document;
