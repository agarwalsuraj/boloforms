/**
 * Generate a sample PDF for testing the Signature Engine
 * Run with: node scripts/generateSamplePdf.js
 */

const { PDFDocument, rgb, StandardFonts } = require('pdf-lib');
const fs = require('fs');
const path = require('path');

async function generateSamplePdf() {
  // Create a new PDF document
  const pdfDoc = await PDFDocument.create();

  // Embed fonts
  const helvetica = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const helveticaBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  // Add a page (A4 size: 595.28 x 841.89 points)
  const page = pdfDoc.addPage([595.28, 841.89]);
  const { width, height } = page.getSize();

  // Colors
  const primaryColor = rgb(0.4, 0.5, 0.92);
  const textColor = rgb(0.2, 0.2, 0.2);
  const grayColor = rgb(0.5, 0.5, 0.5);

  // Header
  page.drawRectangle({
    x: 0,
    y: height - 80,
    width: width,
    height: 80,
    color: primaryColor,
  });

  page.drawText('BOLOFORMS', {
    x: 50,
    y: height - 50,
    size: 28,
    font: helveticaBold,
    color: rgb(1, 1, 1),
  });

  page.drawText('Sample Agreement Document', {
    x: 50,
    y: height - 70,
    size: 12,
    font: helvetica,
    color: rgb(1, 1, 1),
  });

  // Document Title
  page.drawText('NON-DISCLOSURE AGREEMENT', {
    x: 50,
    y: height - 130,
    size: 20,
    font: helveticaBold,
    color: textColor,
  });

  // Date line
  page.drawText('Date: _____________________', {
    x: 400,
    y: height - 130,
    size: 10,
    font: helvetica,
    color: grayColor,
  });

  // Content
  const paragraphs = [
    {
      title: '1. PARTIES',
      content:
        'This Non-Disclosure Agreement ("Agreement") is entered into between the undersigned parties for the purpose of preventing the unauthorized disclosure of Confidential Information as defined below.',
    },
    {
      title: '2. CONFIDENTIAL INFORMATION',
      content:
        'For purposes of this Agreement, "Confidential Information" shall include all information or data that has or could have commercial value or other utility in the business in which Disclosing Party is engaged.',
    },
    {
      title: '3. OBLIGATIONS',
      content:
        'The Receiving Party agrees to: (a) hold the Confidential Information in strict confidence; (b) not to disclose any Confidential Information to third parties; (c) to take reasonable measures to protect the secrecy of the Confidential Information.',
    },
    {
      title: '4. TIME PERIOD',
      content:
        'The obligations of the Receiving Party under this Agreement shall survive for a period of five (5) years from the date of disclosure of the Confidential Information.',
    },
    {
      title: '5. GOVERNING LAW',
      content:
        'This Agreement shall be governed by and construed in accordance with the laws of the jurisdiction in which the Disclosing Party is located.',
    },
  ];

  let yPosition = height - 170;

  for (const para of paragraphs) {
    // Title
    page.drawText(para.title, {
      x: 50,
      y: yPosition,
      size: 12,
      font: helveticaBold,
      color: textColor,
    });
    yPosition -= 20;

    // Content - wrap text
    const words = para.content.split(' ');
    let line = '';
    const maxWidth = 500;

    for (const word of words) {
      const testLine = line + word + ' ';
      const lineWidth = helvetica.widthOfTextAtSize(testLine, 10);

      if (lineWidth > maxWidth) {
        page.drawText(line.trim(), {
          x: 50,
          y: yPosition,
          size: 10,
          font: helvetica,
          color: textColor,
        });
        yPosition -= 14;
        line = word + ' ';
      } else {
        line = testLine;
      }
    }

    if (line.trim()) {
      page.drawText(line.trim(), {
        x: 50,
        y: yPosition,
        size: 10,
        font: helvetica,
        color: textColor,
      });
      yPosition -= 14;
    }

    yPosition -= 15;
  }

  // Signature Section
  yPosition = 200;

  page.drawText('SIGNATURES', {
    x: 50,
    y: yPosition,
    size: 14,
    font: helveticaBold,
    color: textColor,
  });

  yPosition -= 40;

  // Left signature block
  page.drawText('PARTY A (Disclosing Party)', {
    x: 50,
    y: yPosition,
    size: 10,
    font: helveticaBold,
    color: textColor,
  });

  page.drawLine({
    start: { x: 50, y: yPosition - 50 },
    end: { x: 250, y: yPosition - 50 },
    thickness: 1,
    color: grayColor,
  });

  page.drawText('Signature', {
    x: 50,
    y: yPosition - 65,
    size: 8,
    font: helvetica,
    color: grayColor,
  });

  page.drawLine({
    start: { x: 50, y: yPosition - 90 },
    end: { x: 250, y: yPosition - 90 },
    thickness: 1,
    color: grayColor,
  });

  page.drawText('Print Name', {
    x: 50,
    y: yPosition - 105,
    size: 8,
    font: helvetica,
    color: grayColor,
  });

  page.drawLine({
    start: { x: 50, y: yPosition - 130 },
    end: { x: 250, y: yPosition - 130 },
    thickness: 1,
    color: grayColor,
  });

  page.drawText('Date', {
    x: 50,
    y: yPosition - 145,
    size: 8,
    font: helvetica,
    color: grayColor,
  });

  // Right signature block
  page.drawText('PARTY B (Receiving Party)', {
    x: 320,
    y: yPosition,
    size: 10,
    font: helveticaBold,
    color: textColor,
  });

  page.drawLine({
    start: { x: 320, y: yPosition - 50 },
    end: { x: 520, y: yPosition - 50 },
    thickness: 1,
    color: grayColor,
  });

  page.drawText('Signature', {
    x: 320,
    y: yPosition - 65,
    size: 8,
    font: helvetica,
    color: grayColor,
  });

  page.drawLine({
    start: { x: 320, y: yPosition - 90 },
    end: { x: 520, y: yPosition - 90 },
    thickness: 1,
    color: grayColor,
  });

  page.drawText('Print Name', {
    x: 320,
    y: yPosition - 105,
    size: 8,
    font: helvetica,
    color: grayColor,
  });

  page.drawLine({
    start: { x: 320, y: yPosition - 130 },
    end: { x: 520, y: yPosition - 130 },
    thickness: 1,
    color: grayColor,
  });

  page.drawText('Date', {
    x: 320,
    y: yPosition - 145,
    size: 8,
    font: helvetica,
    color: grayColor,
  });

  // Footer
  page.drawText('Document ID: BOLO-NDA-2024-001', {
    x: 50,
    y: 30,
    size: 8,
    font: helvetica,
    color: grayColor,
  });

  page.drawText('Page 1 of 1', {
    x: width - 80,
    y: 30,
    size: 8,
    font: helvetica,
    color: grayColor,
  });

  // Save the PDF
  const pdfBytes = await pdfDoc.save();

  // Write to frontend public folder
  const outputPath = path.join(__dirname, '../../frontend/public/sample.pdf');
  fs.writeFileSync(outputPath, pdfBytes);

  console.log(`Sample PDF created at: ${outputPath}`);
  console.log(`PDF Size: ${width} x ${height} points (A4)`);
}

// Create scripts directory if needed
const scriptsDir = path.dirname(__filename);
if (!fs.existsSync(scriptsDir)) {
  fs.mkdirSync(scriptsDir, { recursive: true });
}

generateSamplePdf()
  .then(() => {
    console.log('Done!');
    process.exit(0);
  })
  .catch((err) => {
    console.error('Error generating PDF:', err);
    process.exit(1);
  });
