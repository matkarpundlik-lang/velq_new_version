module.exports = async function handler(req, reply) {
  if (req.method !== 'POST') return reply.status(405).end();
  if (!req.headers['content-type']?.startsWith('application/json')) return reply.status(415).end();
  const form = req.body || {};
  if (String(form.website || '').trim()) return reply.status(200).json({ inquiryId: 'ignored-honeypot' });
  if (typeof form.name !== 'string' || form.name.trim().length < 2 ||
      typeof form.message !== 'string' || form.message.trim().length < 2 ||
      typeof form.email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email))
    return reply.status(400).end();
  const { VELQ_INTAKE_KEY, VELQ_FIREBASE_API_KEY } = process.env;
  if (!VELQ_INTAKE_KEY || !VELQ_FIREBASE_API_KEY) return reply.status(503).end();
  const inquiryId = 'inq-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
  const rawUrl = String(form.sourceUrl || '');
  const sourceUrl = /^https?:\/\//.test(rawUrl) ? rawUrl.slice(0, 300) : '';
  const subjectText = String(form.subject || '').trim();
  const subject = subjectText.length >= 2 ? subjectText.slice(0, 140) : "New inquiry from VELQ Digital Studio";

  const toInr = (val) => {
    const n = Number(String(val ?? '').replace(/[₹,\s]/g, ''));
    return Number.isFinite(n) && n > 0 && n <= 1000000000 ? Math.round(n) : 0;
  };

  const fields = {
    projectId: { stringValue: "prj-mxxcy41d-fakm4p" },
    projectTitle: { stringValue: "VELQ Digital Studio" },
    division: { stringValue: "VELQ Web" },
    senderName: { stringValue: String(form.name || form.senderName || '').trim().slice(0, 100) },
    senderEmail: { stringValue: String(form.email || form.senderEmail || '').trim().slice(0, 180) },
    senderPhone: { stringValue: String(form.phone || form.senderPhone || '').trim().slice(0, 32) },
    subject: { stringValue: subject },
    message: { stringValue: String(form.message || form.query || '').trim().slice(0, 2000) },
    sourceUrl: { stringValue: sourceUrl },
    sourceType: { stringValue: 'Webhook' },
    status: { stringValue: 'New' },
    intakeKey: { stringValue: VELQ_INTAKE_KEY },
    ownerId: { stringValue: "ZOrbHrJxpCSkXqiYFgtdKw4ufuD3" },
    isSample: { booleanValue: false },
  };

  // Optional pricing fields for automatic Draft INR Invoice & Mail Draft sync
  const planName = String(form.pricingPlan || form.planName || form.plan || '').trim().slice(0, 80);
  const billingCycle = String(form.billingCycle || form.cycle || '').trim().slice(0, 32);
  const planPriceInr = toInr(form.planPriceInr ?? form.planPrice);
  const onboardingFeeInr = toInr(form.onboardingFeeInr ?? form.onboardingFee);
  const addonsTotalInr = toInr(form.addonsTotalInr ?? form.addonsTotal);
  const totalPriceInr = toInr(form.detectedTotalInr ?? form.totalPriceInr ?? form.amountInr);
  if (planName) fields.pricingPlan = { stringValue: planName };
  if (billingCycle) fields.billingCycle = { stringValue: billingCycle };
  if (planPriceInr > 0) fields.planPriceInr = { integerValue: String(planPriceInr) };
  if (onboardingFeeInr > 0) fields.onboardingFeeInr = { integerValue: String(onboardingFeeInr) };
  if (addonsTotalInr > 0) fields.addonsTotalInr = { integerValue: String(addonsTotalInr) };
  if (totalPriceInr > 0) fields.detectedTotalInr = { integerValue: String(totalPriceInr) };

  const res = await fetch("https://firestore.googleapis.com/v1/projects/mega-state-j91ww/databases/ai-studio-2b1c8c27-98a0-4091-802d-381770e2d940/documents:commit?key=" + encodeURIComponent(VELQ_FIREBASE_API_KEY), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      writes: [
        {
          update: {
            name: "projects/mega-state-j91ww/databases/ai-studio-2b1c8c27-98a0-4091-802d-381770e2d940/documents/inquiries/" + inquiryId,
            fields,
          },
          currentDocument: { exists: false },
          updateTransforms: [
            { fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' },
            { fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' },
          ],
        },
      ],
    }),
  });

  if (!res.ok) return reply.status(502).end();
  return reply.status(200).json({ inquiryId });
};