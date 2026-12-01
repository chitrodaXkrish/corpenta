/**
 * Corpenta Global payment screenshot receiver.
 * Script Property required: GOOGLE_APPS_SCRIPT_SECRET.
 * DRIVE_FOLDER_ID can be set as a Script Property to override the configured
 * default folder below.
 * Deploy as a Web App that executes as the owner and is accessible to anyone.
 */
function doPost(e) {
  try {
    var props = PropertiesService.getScriptProperties();
    var expected = props.getProperty('GOOGLE_APPS_SCRIPT_SECRET');
    var folderId = props.getProperty('DRIVE_FOLDER_ID') || '1mnME3gY9fR_rNQnZQ6OOcVGKlTprMWOo';
    var body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    if (!expected || !folderId || !constantTimeEqual(String(body.secret || ''), expected)) {
      return json({ success: false, error: 'Unauthorized or upload is not configured.' });
    }

    var allowed = {
      'image/jpeg': 'jpg',
      'image/png': 'png',
      'image/webp': 'webp'
    };
    var mime = String(body.mimeType || '').toLowerCase();
    var encoded = String(body.base64 || '');
    if (!allowed[mime] || !encoded || encoded.length > 7 * 1024 * 1024) {
      return json({ success: false, error: 'Invalid image.' });
    }

    var bytes = Utilities.base64Decode(encoded);
    if (!bytes.length || bytes.length > 5 * 1024 * 1024) {
      return json({ success: false, error: 'Image exceeds the upload limit.' });
    }
    var filename = safePart(body.fileName || 'payment-screenshot');
    var orderId = safePart(body.orderId || 'unknown-order');
    var timestamp = Utilities.formatDate(new Date(), 'UTC', "yyyyMMdd'T'HHmmss'Z'");
    var blob = Utilities.newBlob(bytes, mime, orderId + '_' + timestamp + '_' + filename);
    var file = DriveApp.getFolderById(folderId).createFile(blob);
    var uploadedAt = String(body.uploadTimestamp || new Date().toISOString());
    file.setDescription([
      'Order ID: ' + orderId,
      'Customer name: ' + safeText(body.customerName),
      'Customer phone number: ' + safeText(body.customerPhone),
      'Payment amount: ' + safeText(body.paymentAmount),
      'Upload timestamp: ' + uploadedAt
    ].join('\n'));
    return json({ success: true, fileId: file.getId() });
  } catch (err) {
    var message = String(err && err.message || '');
    if (/invalid file or folder id/i.test(message)) {
      return json({ success: false, error: 'Drive folder is not accessible. Check the folder ID and the account that owns this script.' });
    }
    return json({ success: false, error: 'Drive upload failed. Check the folder permissions and Drive authorization.' });
  }
}

function safePart(value) {
  return String(value).replace(/[\\/:*?"<>|\r\n]/g, '_').slice(0, 120) || 'upload';
}
function safeText(value) {
  return String(value == null ? '' : value).replace(/[\r\n]/g, ' ').slice(0, 300);
}
function constantTimeEqual(a, b) {
  if (a.length !== b.length) return false;
  var diff = 0;
  for (var i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
function json(value) {
  return ContentService.createTextOutput(JSON.stringify(value))
    .setMimeType(ContentService.MimeType.JSON);
}
