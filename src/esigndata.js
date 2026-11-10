// Shared by the browser and the server: e-signature field types, limits and wording.

// Default sizes are in PDF points (a letter page is 612 x 792).
export const FIELD_TYPES = {
  signature: { label: 'Signature', w: 150, h: 34 },
  initials: { label: 'Initials', w: 48, h: 28 },
  date: { label: 'Date signed', w: 82, h: 16, auto: true },
  name: { label: 'Full name', w: 140, h: 16, auto: true },
  text: { label: 'Text', w: 140, h: 16 },
  checkbox: { label: 'Checkbox', w: 13, h: 13 },
};

export const MAX_SIGNERS = 10;
export const MAX_FIELDS = 400;
export const SIGNER_COLORS = ['#0099d7', '#e8a33d', '#3dbf7a', '#c46cf0', '#ef6b6b', '#4fd1c5', '#f0c94f', '#8f9bff', '#ff8fc7', '#9be15d'];

export const ENV_STATUS = {
  sent: { label: 'Out for signature', tone: 'blue' },
  finalizing: { label: 'Finishing', tone: 'blue' },
  completed: { label: 'Completed', tone: 'good' },
  voided: { label: 'Voided', tone: '' },
  declined: { label: 'Declined', tone: 'bad' },
};

export const SIGNER_STATUS = { queued: 'Waiting their turn', sent: 'Sent', viewed: 'Opened', signed: 'Signed', declined: 'Declined' };

// What the signer agrees to before they can sign (ESIGN Act, 15 U.S.C. § 7001(c)).
export const disclosure = (sender) => [
  `${sender.name} (${sender.email}) is sending you documents to sign electronically through Groundwork.`,
  'By checking the box and continuing, you agree that your electronic signature is the legal equivalent of your handwritten signature, and that you can receive these documents electronically.',
  `You have the right to sign on paper instead. To ask for paper copies, or to withdraw your consent to sign electronically, contact ${sender.name} at ${sender.email}. Withdrawing consent does not affect anything you already signed.`,
  'This consent applies to the documents in this request. To update your email address, contact the sender.',
  'To view, sign and keep these documents you need a current web browser (Chrome, Safari, Edge or Firefox) and a way to view or save PDF files. After everyone signs, you can download the completed copy from this same link.',
];
