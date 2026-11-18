// Terms of Service and Privacy Policy (public). DRAFT — have a lawyer review before relying on it.
// Change these two lines to the legal business that sells Groundwork and its contact address.
const ENTITY = 'Groundwork';
const CONTACT = 'by replying to any email from Groundwork, or through the request form at groundhq.app';
const UPDATED = 'November 18, 2026';

const shell = (title, path, desc, body) => `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title} · Groundwork</title>
<meta name="description" content="${desc}"><link rel="canonical" href="https://groundhq.app${path}">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@100..125,700..800&family=Figtree:wght@400;600;700&display=swap">
<style>
:root{--paper:#e5e5e5;--ink:#151a20;--muted:#4e5966;--rule:#d0d4d9;--blue-ink:#0072a8}
*{box-sizing:border-box}
body{margin:0;background:var(--paper);color:var(--ink);font:16.5px/1.65 'Figtree',system-ui,sans-serif;-webkit-font-smoothing:antialiased}
header{background:#000;color:#fff}
header div{width:min(760px,100% - 32px);margin:0 auto;height:60px;display:flex;align-items:center;justify-content:space-between}
header a{color:#fff;text-decoration:none;font-family:'Archivo',sans-serif;font-stretch:118%;font-weight:800;font-size:18px}
header nav a{font:500 15px 'Figtree',sans-serif;color:#c9d1d9;margin-left:16px}
main{width:min(760px,100% - 32px);margin:0 auto;padding:48px 0 80px}
h1{font-family:'Archivo',sans-serif;font-stretch:118%;font-weight:800;font-size:clamp(34px,6vw,48px);line-height:1.05;margin:0 0 8px}
.upd{color:var(--muted);margin:0 0 32px}
h2{font-size:20px;margin:36px 0 8px}
p,li{color:#2b333c}
ul{padding-left:22px}
a{color:var(--blue-ink)}
.box{background:#fff;border:1px solid var(--rule);border-radius:12px;padding:16px 20px;margin:0 0 28px}
</style></head><body>
<header><div><a href="/">Groundwork</a><nav><a href="/terms">Terms</a><a href="/privacy">Privacy</a></nav></div></header>
<main>${body}</main></body></html>`;

export const termsPage = () => shell('Terms of Service', '/terms', 'The terms for using Groundwork, the real estate CRM, transaction and e-signing platform: trials, billing, cancelling and your data.', `
<h1>Terms of Service</h1><p class="upd">Last updated ${UPDATED}</p>
<div class="box">These terms are an agreement between you (and the company you sign up for) and ${ENTITY} (“we”). By starting a trial or using Groundwork, you agree to them.</div>

<h2>1. What Groundwork is</h2>
<p>Groundwork is software for real estate agents, teams and brokerages: a CRM, transaction files with broker review, e-signing, lead pages and booking links. We provide the software. We are not a brokerage, and we don’t give legal, tax or real estate advice.</p>

<h2>2. Accounts</h2>
<ul><li>The person who signs up is the company’s owner and is responsible for who they give logins to and what those people do in the account.</li>
<li>Keep passwords private. Tell us right away if you think someone got into your account.</li>
<li>You must be at least 18 and able to agree to these terms for your company.</li></ul>

<h2>3. Free trial, billing and cancelling</h2>
<ul><li>New accounts start with a 14-day free trial. A card is required to start. If you don’t cancel before the trial ends, your plan starts and your card is charged.</li>
<li>Plans are billed monthly in advance and renew automatically until cancelled. Team and Brokerage plans include a set number of logins; each login above that is billed at the per-user price on our pricing page, prorated for partial months.</li>
<li>You can cancel anytime in Admin → Billing. Cancelling stops future charges; your account stays on until the end of the period you’ve paid for. We don’t refund partial months.</li>
<li>If a payment fails, we’ll retry it and let you know. If it still isn’t paid, we may pause the account until it is. Your data is kept while paused.</li>
<li>We’ll give at least 30 days’ notice by email before changing what you pay.</li>
<li>Founding-member (presale) pricing stays the same for as long as your subscription stays active, including for users you add. If you cancel or the subscription ends for non-payment, founding-member pricing ends and can’t be restored.</li>
<li>Payments are processed by Stripe. Prices don’t include taxes; you’re responsible for any that apply.</li></ul>

<h2>4. Your data</h2>
<ul><li>Your contacts, files, messages and other content belong to you. You give us permission to store and process it only to run Groundwork for you.</li>
<li>Every company has its own private workspace. Other customers can’t see your data. We don’t sell your data or your clients’ data, and we don’t use it to market to your clients.</li>
<li>You can export your contacts at any time. After your account closes, we delete your company’s data within 60 days, or sooner if you ask.</li>
<li>You’re responsible for having the right to put people’s information into Groundwork and to contact them.</li></ul>

<h2>5. Using Groundwork responsibly</h2>
<p>You agree not to use Groundwork to break the law or anyone’s rights, including laws on calls, texts and email marketing (such as the TCPA and CAN-SPAM), fair housing, privacy and real estate licensing; to send spam; to upload malware; or to try to get into another company’s data or disrupt the service.</p>

<h2>6. E-signatures</h2>
<p>Groundwork records how each signer was identified and when they signed, and attaches a completion certificate. You’re responsible for deciding whether an electronic signature is right for a document and for following your brokerage’s and your state’s rules.</p>

<h2>7. Other services</h2>
<p>Some features connect to services you choose, such as Microsoft or Google email, text messaging, and your website or Zapier. Those services have their own terms. We aren’t responsible for them, and features that rely on them can change if they do.</p>

<h2>8. Availability and changes</h2>
<p>We work to keep Groundwork running and your data safe, but we can’t promise it will always be available or error-free. We may improve or change features. If we remove something important you’re paying for, we’ll tell you ahead of time.</p>

<h2>9. Disclaimers and limits</h2>
<p>Groundwork is provided “as is” to the extent the law allows. We aren’t liable for indirect or consequential losses, such as lost commissions, profits or data. Our total liability for any claim is limited to what you paid us in the 12 months before the claim.</p>

<h2>10. Ending the agreement</h2>
<p>You can cancel at any time. We may suspend or close an account that breaks these terms or doesn’t pay, and we’ll tell you why when we can.</p>

<h2>11. Changes to these terms</h2>
<p>If we change these terms in a way that matters, we’ll email account owners at least 30 days before the change takes effect. Continuing to use Groundwork after that means you accept the new terms.</p>

<h2>12. Law</h2>
<p>These terms are governed by the laws of the State of Arizona. Disputes will be handled in the state or federal courts in Maricopa County, Arizona.</p>

<h2>13. Contact</h2>
<p>Reach us ${CONTACT}.</p>`);

export const privacyPage = () => shell('Privacy Policy', '/privacy', 'What Groundwork collects, why, and who it is shared with. Your company’s data is yours, kept separate from every other company, and never sold.', `
<h1>Privacy Policy</h1><p class="upd">Last updated ${UPDATED}</p>
<div class="box">This explains what ${ENTITY} collects, why, and who it’s shared with. In short: your company’s data is yours, it’s kept separate from every other company, and we don’t sell it.</div>

<h2>What we collect</h2>
<ul><li><b>Account details:</b> names, emails and phone numbers of the people who sign up and the logins they create.</li>
<li><b>Your company’s content:</b> the contacts, notes, messages, transactions, documents and signatures you put into Groundwork. This often includes information about your clients.</li>
<li><b>Billing:</b> your plan and payment status. Card details go straight to Stripe; we never see or store your full card number.</li>
<li><b>Usage and security records:</b> sign-in times, IP addresses and basic logs we need to keep the service secure and working.</li>
<li><b>Email activity:</b> when you send email from Groundwork, we can record whether it was opened or a link was clicked, and show that to you.</li>
<li><b>Website requests:</b> what you type into the demo or sign-up forms on our home page.</li></ul>

<h2>How we use it</h2>
<p>To run Groundwork for you, keep it secure, bill you, answer you, and tell you about important changes to the service. We don’t sell personal information, and we don’t use your clients’ information for our own marketing.</p>

<h2>Your clients’ information</h2>
<p>For the client information you store in Groundwork, your company decides what goes in and how it’s used; we process it on your behalf. If one of your clients asks about their information, we’ll help you respond.</p>

<h2>Who we share it with</h2>
<p>Only the service providers that run parts of Groundwork, and only for that purpose:</p>
<ul><li>Netlify (hosting) and Supabase (database and file storage)</li>
<li>Stripe (payments)</li>
<li>Resend (sending email), and Microsoft or Google if you connect your mailbox or calendar</li>
<li>Twilio (texts and calls), if your company turns it on</li></ul>
<p>We may also share information if the law requires it, or as part of a sale or merger of the business, in which case this policy continues to apply.</p>

<h2>Security</h2>
<p>Each company’s data is kept in its own private workspace. Connections are encrypted, passwords are stored only as secure hashes, and access is limited to the logins your company creates.</p>

<h2>How long we keep it</h2>
<p>For as long as your account is open. After it closes, we delete your company’s data within 60 days, unless the law requires us to keep something longer. Backups age out on their own schedule.</p>

<h2>Your choices</h2>
<p>You can see, change, export or delete the information in your account. To ask us about your information, or to delete your account, contact us ${CONTACT}.</p>

<h2>Children</h2>
<p>Groundwork is for businesses and isn’t meant for anyone under 18.</p>

<h2>Changes</h2>
<p>If we make important changes to this policy, we’ll email account owners before they take effect.</p>`);
