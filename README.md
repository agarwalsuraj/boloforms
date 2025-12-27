# BoloForms Signature Injection Engine

A full-stack PDF signature and form field injection system that bridges the gap between browser coordinates and PDF coordinates, enabling reliable document signing regardless of screen size.

## The Core Problem

**Web browsers and PDF files speak different languages:**

| Aspect | Browser (Frontend) | PDF (Backend) |
|--------|-------------------|---------------|
| Origin Point | TOP-LEFT corner | BOTTOM-LEFT corner |
| Units | CSS Pixels | Points (72 DPI) |
| Y-Axis | Increases DOWNWARD | Increases UPWARD |
| Responsiveness | Variable screen sizes | Fixed dimensions |

**Standard A4 PDF:** 595.28 x 841.89 points (8.27 x 11.69 inches)

## The Solution: Percentage-Based Coordinate System

Instead of storing pixel coordinates (which are screen-dependent), we store **normalized percentages** relative to the PDF dimensions. This ensures:

1. Fields maintain their position relative to PDF content across all screen sizes
2. The same field placement works on mobile, tablet, and desktop
3. Coordinates can be accurately converted to PDF points on the backend

### Coordinate Conversion Math

```
Frontend Coordinate → Percentage → PDF Points

1. PIXEL TO PERCENTAGE:
   xPercent = (pixelX / containerWidth) * 100
   yPercent = (pixelY / containerHeight) * 100

2. PERCENTAGE TO PDF POINTS:
   pdfX = (xPercent / 100) * pdfWidth

   // Y-axis flip (most critical part!)
   yFromTop = (yPercent / 100) * pdfHeight
   pdfY = pdfHeight - yFromTop - fieldHeight
```

**Why subtract fieldHeight?**
- Browser positions elements from their TOP-LEFT corner
- PDF positions elements from their BOTTOM-LEFT corner
- We must account for the element's height when flipping coordinates

## Project Structure

```
BoloForms/
├── frontend/                 # React application
│   ├── src/
│   │   ├── components/
│   │   │   ├── PDFViewer.jsx      # PDF rendering with react-pdf
│   │   │   ├── PDFEditor.jsx      # Main editor with drag-drop
│   │   │   ├── DraggableField.jsx # Resizable field components
│   │   │   ├── FieldToolbar.jsx   # Field type selector
│   │   │   └── SignatureModal.jsx # Signature drawing canvas
│   │   ├── utils/
│   │   │   └── coordinateUtils.js # Coordinate conversion logic
│   │   ├── App.js
│   │   └── App.css
│   └── public/
│       └── sample.pdf             # Sample NDA document
│
├── backend/                  # Express server
│   ├── server.js             # Main Express server
│   ├── routes/
│   │   └── api.js            # API endpoints
│   ├── models/
│   │   └── Document.js       # MongoDB schema
│   ├── utils/
│   │   ├── pdfUtils.js       # PDF manipulation & coordinate conversion
│   │   └── hashUtils.js      # SHA-256 hashing for audit trail
│   ├── scripts/
│   │   └── generateSamplePdf.js
│   ├── uploads/              # Uploaded PDFs
│   └── signed/               # Signed PDFs output
│
└── README.md
```

## Features

### Frontend
- **PDF Viewer**: Renders PDF using react-pdf/PDF.js
- **Drag & Drop**: 5 field types (Signature, Text, Image, Date, Radio/Checkbox)
- **Resizable Fields**: Drag corners to resize any field
- **Responsive**: Field positions maintained across screen sizes
- **Editor Mode**: Place and arrange fields
- **Signing Mode**: Fill in field values and sign

### Backend
- **PDF Processing**: Uses pdf-lib to overlay content
- **Coordinate Conversion**: Converts percentages to PDF points
- **Aspect Ratio Preservation**: Images/signatures fit without distortion
- **SHA-256 Hashing**: Audit trail for document integrity
- **MongoDB Storage**: Document history and verification

## API Endpoints

### `POST /api/sign-pdf`
Sign a PDF with field data.

**Request:**
```json
{
  "documentId": "doc_123",
  "pdfUrl": "/sample.pdf",
  "fields": [
    {
      "id": "field_1",
      "type": "signature",
      "pageNumber": 1,
      "position": {
        "xPercent": 10,
        "yPercent": 70,
        "widthPercent": 30,
        "heightPercent": 10
      },
      "value": "data:image/png;base64,..."
    }
  ]
}
```

**Response:**
```json
{
  "success": true,
  "documentId": "doc_123",
  "signedPdfUrl": "http://localhost:5000/signed/signed_doc_123.pdf",
  "auditTrail": {
    "originalHash": "abc123...",
    "signedHash": "def456...",
    "algorithm": "SHA-256",
    "signedAt": "2024-01-15T10:30:00.000Z"
  }
}
```

### `POST /api/upload-pdf`
Upload a PDF for signing.

### `GET /api/document/:id`
Get document details and audit trail.

### `GET /api/verify/:id`
Verify document integrity using stored hashes.

## Quick Start

### Prerequisites
- Node.js 18+
- MongoDB (optional - app works without it)

### Installation

```bash
# Clone the repository
git clone <your-repo-url>
cd BoloForms

# Install backend dependencies
cd backend
npm install

# Generate sample PDF
npm run generate-pdf

# Start backend server
npm start

# In a new terminal, install frontend dependencies
cd ../frontend
npm install

# Start frontend
npm start
```

### Running

1. **Backend**: `http://localhost:5000`
2. **Frontend**: `http://localhost:3000`

## Usage Flow

1. **Editor Mode**
   - Drag field types from toolbar onto PDF
   - Position and resize fields as needed
   - Click "Save Template" when done

2. **Signing Mode**
   - Fill in text fields
   - Click signature fields to draw signature
   - Upload images where needed
   - Select dates and checkboxes
   - Click "Complete & Sign"

3. **Download**
   - Signed PDF is generated with all fields burned in
   - Document hash stored for verification

## The Coordinate Math Explained

```javascript
/**
 * Example: Place a signature at 10% from left, 70% from top
 *
 * PDF Dimensions: 595.28 x 841.89 points (A4)
 * Field Size: 30% width x 10% height
 */

// Input (from frontend)
const position = {
  xPercent: 10,
  yPercent: 70,
  widthPercent: 30,
  heightPercent: 10
};

// Step 1: Calculate X (straightforward)
const x = (10 / 100) * 595.28 = 59.528 points

// Step 2: Calculate dimensions
const width = (30 / 100) * 595.28 = 178.584 points
const height = (10 / 100) * 841.89 = 84.189 points

// Step 3: Calculate Y (the tricky part!)
// Browser: y=0 at top, 70% down means 70% from top
// PDF: y=0 at bottom, need to flip

const yFromTop = (70 / 100) * 841.89 = 589.323 points from top

// Flip to PDF coordinate system:
// Subtract from total height AND subtract field height
// (because we're positioning the bottom-left corner)
const y = 841.89 - 589.323 - 84.189 = 168.378 points from bottom

// Final PDF coordinates
{
  x: 59.528,      // from left edge
  y: 168.378,     // from bottom edge
  width: 178.584,
  height: 84.189
}
```

## Aspect Ratio Preservation

When a signature image doesn't match the field box:

```javascript
function calculateAspectRatioFit(imageWidth, imageHeight, boxWidth, boxHeight) {
  const imageRatio = imageWidth / imageHeight;
  const boxRatio = boxWidth / boxHeight;

  if (imageRatio > boxRatio) {
    // Image is wider - fit to width
    finalWidth = boxWidth;
    finalHeight = boxWidth / imageRatio;
  } else {
    // Image is taller - fit to height
    finalHeight = boxHeight;
    finalWidth = boxHeight * imageRatio;
  }

  // Center in box
  offsetX = (boxWidth - finalWidth) / 2;
  offsetY = (boxHeight - finalHeight) / 2;
}
```

## Security & Audit Trail

Every document operation is tracked:

1. **Before Signing**: SHA-256 hash of original PDF calculated
2. **After Signing**: SHA-256 hash of signed PDF calculated
3. **Storage**: Both hashes stored in MongoDB with timestamps
4. **Verification**: Compare current file hash against stored hashes

```javascript
// Hash calculation
const crypto = require('crypto');
const hash = crypto.createHash('sha256').update(pdfBuffer).digest('hex');
```

## Deployment

### Frontend (Vercel/Netlify)
```bash
cd frontend
npm run build
# Deploy build/ folder
```

Set environment variable:
```
REACT_APP_API_URL=https://your-backend-url.com
```

### Backend (Render/Railway)
```bash
cd backend
# Deploy with start command: npm start
```

Set environment variables:
```
PORT=5000
MONGODB_URI=mongodb+srv://...
```

## Tech Stack

**Frontend:**
- React.js
- react-pdf / PDF.js
- react-rnd (drag & resize)
- Axios

**Backend:**
- Node.js / Express
- pdf-lib (PDF manipulation)
- MongoDB / Mongoose
- crypto (SHA-256 hashing)
