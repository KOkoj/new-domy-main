import { Resend } from 'resend';
import { GoogleGenerativeAI } from '@google/generative-ai';
import { PREMIUM_PDFS_ENABLED } from '@/lib/featureFlags';
import { getPublicSiteUrl } from '@/lib/siteUrl';
import { getWelcomeEmailTemplate } from '@/lib/welcomeEmail';
import { TEAM_CONTACTS } from '@/lib/contactDetails';
import {
  INQUIRY_TYPE_LABELS,
  formatPreferredCall,
  resolveInquiryReplyEnvelope
} from '@/lib/inquiryStatus.mjs';

const isResendConfigured =
  process.env.RESEND_API_KEY && process.env.RESEND_API_KEY.startsWith('re_');

const resend = isResendConfigured ? new Resend(process.env.RESEND_API_KEY) : null;

let genAI = null;
let geminiModel = null;

if (process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'placeholder') {
  genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);

  for (const model of ['gemini-2.5-flash', 'gemini-2.0-flash']) {
    try {
      geminiModel = genAI.getGenerativeModel({ model });
      break;
    } catch {
      // Model not available, try next
    }
  }
}

class EmailService {
  constructor() {
    this.isConfigured = isResendConfigured;
    this.isAIConfigured =
      process.env.GEMINI_API_KEY &&
      process.env.GEMINI_API_KEY !== 'placeholder' &&
      geminiModel !== null;
  }

  getBaseUrl() {
    return getPublicSiteUrl();
  }

  buildUrl(path) {
    const baseUrl = this.getBaseUrl();
    return baseUrl ? `${baseUrl}${path}` : null;
  }

  renderButton(url, label) {
    if (!url || !label) return '';
    return `<p style="margin: 24px 0;"><a href="${url}" style="background: #0f172a; color: #ffffff; padding: 10px 18px; text-decoration: none; border-radius: 6px; display: inline-block;">${label}</a></p>`;
  }

  escapeHtml(value) {
    return String(value || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  // Email subject/header values must never contain raw newlines (header injection).
  sanitizeHeaderValue(value) {
    return String(value || '').replace(/[\r\n]+/g, ' ').trim();
  }

  formatMessageHtml(message) {
    return this.escapeHtml(message).replace(/\r?\n/g, '<br>');
  }

  renderShell({ eyebrow, title, intro, body, bullets = [], ctaLabel, ctaUrl, closing }) {
    const listHtml =
      bullets.length > 0
        ? `<ul style="padding-left: 20px; margin: 16px 0;">${bullets
            .map((item) => `<li style="margin: 8px 0;">${item}</li>`)
            .join('')}</ul>`
        : '';

    return `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; color: #0f172a; line-height: 1.6;">
        ${eyebrow ? `<p style="font-size: 12px; letter-spacing: 0.08em; text-transform: uppercase; color: #64748b; margin-bottom: 8px;">${eyebrow}</p>` : ''}
        <h1 style="font-size: 28px; line-height: 1.2; margin: 0 0 16px;">${title}</h1>
        ${intro ? `<p>${intro}</p>` : ''}
        ${body ? `<p>${body}</p>` : ''}
        ${listHtml}
        ${this.renderButton(ctaUrl, ctaLabel)}
        ${closing ? `<p>${closing}</p>` : ''}
        <p style="margin-top: 24px;">Domy v Itálii</p>
      </div>
    `;
  }

  formatPlainText({ intro, body, bullets = [], url, closing }) {
    const bulletBlock = bullets.length > 0 ? `\n- ${bullets.join('\n- ')}` : '';
    return [intro, body, bulletBlock.trim(), url || '', closing, 'Domy v Itálii']
      .filter(Boolean)
      .join('\n\n');
  }

  async generateAIContent(type, data) {
    if (!this.isAIConfigured || !genAI) {
      return null;
    }

    // Build only the requested prompt. These used to be plain object-literal
    // values, which meant every template (including 'property-alert', which
    // reads data.properties.length) was evaluated on every call regardless of
    // `type` -- crashing with "Cannot read properties of undefined" whenever
    // welcome/inquiry-response were requested, since `data.properties` isn't
    // passed for those.
    const promptBuilders = {
      welcome: (d) => `Write a concise welcome email for ${d.userName}. Return JSON with keys subject and body.`,
      'inquiry-response': (d) =>
        `Write a concise inquiry confirmation email for ${d.userName} about "${d.propertyTitle}". Return JSON with keys subject and body.`,
      'property-alert': (d) =>
        `Write a concise property alert email for ${d.userName}. We found ${d.properties?.length ?? 0} properties. Return JSON with keys subject and body.`
    };

    const promptBuilder = promptBuilders[type];
    if (!promptBuilder) return null;
    const prompt = promptBuilder(data);

    for (const model of ['gemini-2.5-flash', 'gemini-2.0-flash']) {
      try {
        const currentModel = genAI.getGenerativeModel({ model });
        const result = await currentModel.generateContent(prompt);
        const text = result.response.text().trim().replace(/^```json\s*/i, '').replace(/\s*```$/, '');
        const content = JSON.parse(text);
        if (content?.subject && content?.body) {
          return content;
        }
      } catch (error) {
        console.error(`[EMAIL SYSTEM] AI generation failed with ${model}:`, error.message);
      }
    }

    return null;
  }

  // `from` overrides RESEND_FROM_EMAIL (auth e-mails use a fixed sender).
  // `sensitive` e-mails (they contain a password) are never written to the
  // log in production and fail instead of being "simulated".
  async sendEmail({ to, subject, text, html, replyTo, from, bcc, sensitive = false }) {
    if (!this.isConfigured && sensitive) {
      if (process.env.NODE_ENV === 'production') {
        console.error('[EMAIL SYSTEM] Resend is not configured; sensitive e-mail not sent.');
        return { success: false, provider: 'simulation', error: 'Resend not configured' };
      }
      console.log('[EMAIL SYSTEM] SIMULATION MODE (dev) - sensitive e-mail NOT sent');
      console.log('To:', to, '| Subject:', subject);
      console.log(text);
      return { success: true, provider: 'simulation' };
    }

    if (!this.isConfigured) {
      console.log('\n========================================');
      console.log('[EMAIL SYSTEM] SIMULATION MODE - Email NOT sent');
      console.log('========================================');
      console.log('From (System):', process.env.RESEND_FROM_EMAIL || '(Not Set)');
      console.log('To:', to);
      console.log('Reply-To:', replyTo || '(Default)');
      if (from) console.log('From (Override):', from);
      if (bcc) console.log('Bcc:', bcc);
      console.log('Subject:', subject);
      console.log('---');
      console.log('Text Content:');
      console.log(text);
      console.log('---');
      console.log('HTML Content:');
      console.log(html);
      console.log('========================================\n');

      return {
        success: true,
        provider: 'simulation',
        message: 'Email logged to console (Resend not configured)'
      };
    }

    const verifiedSender = from || process.env.RESEND_FROM_EMAIL;
    if (!verifiedSender) {
      const errorMsg =
        'Missing RESEND_FROM_EMAIL environment variable. Resend requires a verified sender.';
      console.error(`[EMAIL SYSTEM] ${errorMsg}`);
      return {
        success: false,
        provider: 'resend',
        error: errorMsg
      };
    }

    try {
      const msg = {
        to,
        from: verifiedSender,
        replyTo,
        bcc,
        subject,
        text,
        html
      };

      Object.keys(msg).forEach((key) => msg[key] === undefined && delete msg[key]);

      const { data, error } = await resend.emails.send(msg);

      if (error) {
        console.error('[EMAIL SYSTEM] Error sending email via Resend:', error.message || error);
        return {
          success: false,
          provider: 'resend',
          error: error.message || 'Unknown Resend error'
        };
      }

      return {
        success: true,
        provider: 'resend',
        statusCode: 200,
        id: data?.id
      };
    } catch (error) {
      console.error('[EMAIL SYSTEM] Error sending email via Resend:', error.message);
      return {
        success: false,
        provider: 'resend',
        error: error.message
      };
    }
  }

  async sendPropertyAlert({ userEmail, userName, properties, searchCriteria }) {
    const aiContent = await this.generateAIContent('property-alert', {
      userName,
      properties,
      searchCriteria
    });

    const recommendationsUrl = this.buildUrl('/dashboard/recommendations');
    const criteriaSummary = [
      searchCriteria?.type ? `Property type: ${searchCriteria.type}` : null,
      searchCriteria?.city ? `Area: ${searchCriteria.city}` : null,
      searchCriteria?.priceMin ? `Minimum budget: EUR ${searchCriteria.priceMin}` : null,
      searchCriteria?.priceMax ? `Maximum budget: EUR ${searchCriteria.priceMax}` : null
    ].filter(Boolean);

    const subject =
      aiContent?.subject ||
      `${properties.length} new propert${properties.length === 1 ? 'y' : 'ies'} matching your search`;

    const intro = `Hi ${userName}, we found ${properties.length} new propert${properties.length === 1 ? 'y' : 'ies'} matching your saved search.`;
    const body =
      aiContent?.body ||
      'Open your dashboard to review the new listings and decide which ones are worth a closer look.';

    return this.sendEmail({
      to: userEmail,
      subject,
      text: this.formatPlainText({
        intro,
        body,
        bullets: criteriaSummary,
        url: recommendationsUrl || 'Log in to your dashboard to review the new matches.',
        closing:
          'If you no longer want these alerts, you can change your notification preferences in your account.'
      }),
      html: this.renderShell({
        eyebrow: 'Property alerts',
        title: subject,
        intro,
        body,
        bullets: criteriaSummary,
        ctaLabel: recommendationsUrl ? 'View matching properties' : null,
        ctaUrl: recommendationsUrl,
        closing:
          'If you no longer want these alerts, you can change your notification preferences in your account.'
      })
    });
  }

  // Transactional confirmation sent for every inquiry that includes an email
  // address (property, general contact, call booking, concierge), regardless
  // of auth state. This is sent on a legitimate-interest basis and must never
  // be gated on the marketing_emails preference.
  async sendInquiryConfirmation({
    userEmail,
    userName,
    type = 'property',
    propertyTitle,
    inquiryMessage,
    preferredDate,
    preferredTime,
    timezone
  }) {
    const contactUrl = this.buildUrl('/contact');
    const safeName = userName || 'zájemce';
    const preferredSlot = [preferredDate, preferredTime].filter(Boolean).join(' ');

    const copyByType = {
      general: {
        subject: 'Děkujeme za zprávu',
        body: 'Děkujeme za zprávu, ozveme se do 24 hodin.'
      },
      call_booking: {
        subject: 'Potvrzení žádosti o telefonát',
        body: [
          'Děkujeme za žádost o telefonát.',
          preferredSlot
            ? `Požadovaný termín: ${preferredSlot}${timezone ? ` (${timezone})` : ''}.`
            : null,
          'Termín vám co nejdříve potvrdíme e-mailem.'
        ]
          .filter(Boolean)
          .join(' ')
      },
      concierge: {
        subject: 'Potvrzení požadavku na služby konzultanta',
        body: 'Děkujeme za váš požadavek. Náš tým se vám brzy ozve s dalšími kroky.'
      },
      property: {
        subject: propertyTitle ? `Potvrzení poptávky: ${propertyTitle}` : 'Potvrzení poptávky',
        body: propertyTitle
          ? `Děkujeme za zájem o nemovitost „${propertyTitle}“. Ozveme se vám co nejdříve.`
          : 'Děkujeme za vaši poptávku. Ozveme se vám co nejdříve.'
      }
    };

    const copy = copyByType[type] || copyByType.property;
    const aiContent =
      type === 'property'
        ? await this.generateAIContent('inquiry-response', {
            userName: safeName,
            propertyTitle,
            inquiryMessage
          })
        : null;

    const subject = copy.subject;
    const intro = `Dobrý den ${safeName},`;
    const body = aiContent?.body || copy.body;
    const bullets = inquiryMessage ? [`Vaše zpráva: ${inquiryMessage}`] : [];
    const closing =
      'Pokud budete potřebovat cokoli doplnit, odpovězte na tento e-mail nebo nás kontaktujte přes web.';
    const footerText = contactUrl
      ? `Tento e-mail souvisí s vaší poptávkou. Kontakt: ${contactUrl}`
      : 'Tento e-mail souvisí s vaší poptávkou.';
    const footerHtml = contactUrl
      ? `Tento e-mail souvisí s vaší poptávkou. Kontakt: <a href="${this.escapeHtml(contactUrl)}">${this.escapeHtml(contactUrl)}</a>`
      : 'Tento e-mail souvisí s vaší poptávkou.';

    return this.sendEmail({
      to: userEmail,
      subject,
      text: this.formatPlainText({
        intro,
        body,
        bullets,
        closing: `${closing}\n\n${footerText}`
      }),
      html: this.renderShell({
        eyebrow: 'Potvrzení poptávky',
        title: this.escapeHtml(subject),
        intro: this.escapeHtml(intro),
        body: this.formatMessageHtml(body),
        bullets: bullets.map((item) => this.escapeHtml(item)),
        closing: `${this.escapeHtml(closing)}<br><br><span style="color:#64748b; font-size:13px;">${footerHtml}</span>`
      })
    });
  }

  // Rejects unset values and obvious unfilled template placeholders (e.g. a
  // deploy that copied env.template without editing it) so a lead notification
  // never gets silently "sent" to a domain nobody owns.
  isPlaceholderAdminEmail(value) {
    const normalized = String(value || '').trim().toLowerCase();
    if (!normalized) return true;
    return /@(yourdomain\.com|example\.com|domain\.com)$/.test(normalized);
  }

  // Internal notification sent to the team on every new inquiry, regardless
  // of type, so no lead sits unnoticed in the database. Reply-To is the
  // visitor, so answering from the mailbox goes straight to them.
  async sendAdminInquiryNotification({
    type = 'property',
    name,
    email,
    phone,
    message,
    propertyTitle,
    propertyUrl,
    preferredDate,
    preferredTime,
    timezone,
    inquiryId
  }) {
    const adminEmail = process.env.ADMIN_NOTIFY_EMAIL;
    if (this.isPlaceholderAdminEmail(adminEmail)) {
      const reason = !adminEmail
        ? 'ADMIN_NOTIFY_EMAIL is not configured'
        : `ADMIN_NOTIFY_EMAIL is still set to an unfilled placeholder ("${adminEmail}"); set it to a real inbox`;
      console.error(`[EMAIL SYSTEM] ${reason}`);
      return {
        success: false,
        provider: 'none',
        error: reason
      };
    }

    const typeLabel = INQUIRY_TYPE_LABELS[type] || 'Dotaz';
    const safeName = this.sanitizeHeaderValue(name) || 'návštěvník webu';
    const inquiriesUrl = this.buildUrl(
      inquiryId ? `/admin/inquiries?id=${encodeURIComponent(inquiryId)}` : '/admin/inquiries'
    );
    const subject = `${typeLabel}: ${safeName}`;
    const preferredCall = formatPreferredCall({ date: preferredDate, time: preferredTime, timezone });
    const visitorEmail = this.sanitizeHeaderValue(email);
    const replyTo = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(visitorEmail) ? visitorEmail : undefined;

    const details = [
      `Typ: ${typeLabel}`,
      `Jméno: ${name || '-'}`,
      `E-mail: ${email || '-'}`,
      `Telefon: ${phone || 'neuveden'}`,
      propertyTitle ? `Dům: ${propertyTitle}` : null,
      propertyUrl ? `Odkaz na dům: ${propertyUrl}` : null,
      preferredCall ? `Preferovaný termín hovoru: ${preferredCall}` : null
    ].filter(Boolean);

    const intro = 'Na webu přišel nový dotaz. Odpovědí na tento e-mail píšete rovnou zájemci.';
    const messageBody = message ? `Zpráva: ${message}` : 'Zpráva nebyla vyplněna.';
    const closing = 'Dotaz najdete v adminu, kde jde odpovědět a změnit jeho stav.';

    return this.sendEmail({
      to: adminEmail,
      replyTo,
      subject,
      text: this.formatPlainText({
        intro,
        body: messageBody,
        bullets: details,
        url: inquiriesUrl || '',
        closing
      }),
      html: this.renderShell({
        title: this.escapeHtml(subject),
        intro: this.escapeHtml(intro),
        body: this.formatMessageHtml(messageBody),
        bullets: details.map((item) => this.escapeHtml(item)),
        ctaLabel: inquiriesUrl ? 'Otevřít dotaz v adminu' : null,
        ctaUrl: inquiriesUrl,
        closing
      })
    });
  }

  // Sender identity of admin replies: Lucie, with Reply-To and a BCC copy
  // to her mailbox. Env: INQUIRY_REPLY_FROM, INQUIRY_REPLY_TO, INQUIRY_REPLY_BCC.
  getInquiryReplyEnvelope() {
    const lucie = TEAM_CONTACTS[0];
    return resolveInquiryReplyEnvelope(process.env, {
      from: `${lucie.name} | Domy v Itálii <${lucie.email}>`,
      replyTo: lucie.email,
      bcc: lucie.email
    });
  }

  // Client-facing reply written in the admin, sent as Lucie. Copy is Czech to
  // match the rest of the client emails. `propertyTitle` must be a
  // human-readable title (never a listing slug/ID); without it the subject is generic.
  async sendInquiryResponse({ userEmail, userName, propertyTitle, inquiryMessage, responseMessage }) {
    const safeTitle = this.sanitizeHeaderValue(propertyTitle);
    const subject = safeTitle
      ? `Odpověď na vaši poptávku: ${safeTitle}`
      : 'Odpověď na vaši poptávku';
    const intro = userName ? `Dobrý den ${userName},` : 'Dobrý den,';
    const body = responseMessage;
    const signature = 'Lucie Kučerová, Domy v Itálii';
    const envelope = this.getInquiryReplyEnvelope();

    const text = [
      intro,
      body,
      `S pozdravem\n${signature}`,
      inquiryMessage ? `Vaše původní zpráva:\n${inquiryMessage}` : null
    ].filter(Boolean).join('\n\n');

    const result = await this.sendEmail({
      to: userEmail,
      from: envelope.from,
      replyTo: envelope.replyTo,
      bcc: envelope.bcc || undefined,
      subject,
      text,
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; color: #0f172a; line-height: 1.6; font-size: 16px;">
          <p>${this.escapeHtml(intro)}</p>
          <p>${this.formatMessageHtml(body)}</p>
          <p>S pozdravem<br>${this.escapeHtml(signature)}</p>
          ${inquiryMessage ? `<div style="margin: 24px 0; padding: 14px 16px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; color: #475569;"><strong>Vaše původní zpráva:</strong><br>${this.formatMessageHtml(inquiryMessage)}</div>` : ''}
        </div>
      `
    });

    return { ...result, envelope, subject, text };
  }

  async sendWelcomeEmail({ userEmail, userName, language = 'cs', dashboardUrl: dashboardUrlOverride }) {
    const dashboardUrl = dashboardUrlOverride || this.buildUrl('/dashboard');
    const copy = getWelcomeEmailTemplate({
      userName,
      language,
      dashboardUrl
    });

    return this.sendEmail({
      to: userEmail,
      subject: copy.subject,
      text: this.formatPlainText({
        intro: copy.intro,
        body: copy.body,
        bullets: copy.bullets,
        url: dashboardUrl || copy.ctaLabel,
        closing: copy.closing
      }),
      html: this.renderShell({
        eyebrow: copy.eyebrow,
        title: copy.title,
        intro: this.escapeHtml(copy.intro),
        body: this.escapeHtml(copy.body),
        bullets: copy.bullets.map((item) => this.escapeHtml(item)),
        ctaLabel: dashboardUrl ? copy.ctaLabel : null,
        ctaUrl: dashboardUrl,
        closing: this.escapeHtml(copy.closing)
      })
    });
  }

  async sendFreePdfUpsellEmail({
    userEmail,
    userName,
    language = 'it',
    freePdfKey = 'inspections-guide',
    premiumProductKey = 'premium-domy'
  }) {
    const safeLanguage = language === 'cs' || language === 'en' ? language : 'it';
    const followUpUrl = PREMIUM_PDFS_ENABLED
      ? `${this.getBaseUrl()}/premium?product=${encodeURIComponent(premiumProductKey)}`
      : this.buildUrl('/contact');
    const promotePremium = PREMIUM_PDFS_ENABLED;

    const freePdfTopicByLanguage = {
      'inspections-guide': {
        it: 'sulle visite immobiliari in Italia',
        en: 'for property viewings in Italy',
        cs: 'pro prohlídky nemovitostí v Itálii'
      },
      'mistakes-guide': {
        it: 'sugli errori comuni da evitare quando si acquista in Italia',
        en: 'about common mistakes to avoid when buying in Italy',
        cs: 'o častých chybách, kterým je dobré se při koupi v Itálii vyhnout'
      }
    };

    const freePdfTopic =
      freePdfTopicByLanguage[freePdfKey] || freePdfTopicByLanguage['inspections-guide'];

    const copy = {
      it: {
        subject: 'Grazie per aver scaricato il PDF gratuito',
        title: promotePremium ? 'Più chiarezza oggi, meno sorprese domani' : 'Continuiamo da qui',
        greeting: `Ciao ${userName},`,
        intro: `Grazie per aver scaricato la nostra guida gratuita ${freePdfTopic.it}.`,
        body: promotePremium
          ? 'Più informazioni dettagliate ricevi, più diventa semplice e trasparente acquistare casa in Italia. Per questo offriamo anche documenti premium con contenuti approfonditi e pratici, pensati per chi vuole procedere con metodo.'
          : 'Se vuoi capire quali controlli abbiano davvero senso nel tuo caso, puoi continuare con le guide gratuite oppure scriverci direttamente.',
        bullets: promotePremium
          ? [
              'controlli essenziali prima dei passaggi vincolanti',
              'spiegazioni chiare su costi, rischi e priorità',
              'struttura operativa concreta, passo dopo passo'
            ]
          : [
              'guida gratuita su costi e imposte',
              'approfondimento gratuito sul ruolo del notaio',
              'contatto diretto per orientarti sui prossimi passi'
            ],
        cta: promotePremium ? 'Apri il PDF premium' : 'Contattaci',
        closing: promotePremium
          ? 'Puoi accedere al materiale di approfondimento quando vuoi.'
          : 'Se vuoi, rispondi a questa email o contattaci dal sito e ti aiutiamo a capire i prossimi passi.'
      },
      en: {
        subject: 'Thank you for downloading the free PDF',
        title: promotePremium ? 'More clarity today, fewer surprises tomorrow' : 'Let us continue from here',
        greeting: `Hi ${userName},`,
        intro: `Thank you for downloading our free guide ${freePdfTopic.en}.`,
        body: promotePremium
          ? 'The more detailed information you have, the easier and more transparent buying a home in Italy becomes. That is why we also offer deeper practical material for people who want to move forward with a clear method.'
          : 'If you want to understand which next checks make sense in your case, continue with the free guides or contact us directly.',
        bullets: promotePremium
          ? [
              'essential checks before binding steps',
              'clear explanations of costs, risks, and priorities',
              'a practical step-by-step structure'
            ]
          : [
              'free guide about costs and taxes',
              'free guide about the notary role',
              'direct contact for the next steps'
            ],
        cta: promotePremium ? 'Open the premium PDF' : 'Contact us',
        closing: promotePremium
          ? 'You can access the deeper material whenever it suits you.'
          : 'If you want, reply to this email or contact us through the site and we will help you identify the next steps.'
      },
      cs: {
        subject: 'Děkujeme, že jste si stáhli PDF zdarma',
        title: promotePremium ? 'Více jasnosti dnes, méně překvapení zítra' : 'Můžeme pokračovat odsud',
        greeting: `Dobrý den ${userName},`,
        intro: `Děkujeme, že jste si stáhli náš bezplatný průvodce ${freePdfTopic.cs}.`,
        body: promotePremium
          ? 'Čím více detailních informací máte, tím snazší je koupit nemovitost v Itálii s větším klidem. Proto nabízíme i hlubší praktické materiály pro lidi, kteří chtějí postupovat systémově.'
          : 'Pokud chcete pochopit, které další kontroly dávají smysl ve vašem případě, pokračujte bezplatnými průvodci nebo nám napište přímo.',
        bullets: promotePremium
          ? [
              'základní kontroly před důležitými kroky',
              'přehledné vysvětlení nákladů, rizik a priorit',
              'konkrétní postup krok za krokem'
            ]
          : [
              'bezplatný průvodce o nákladech a daních',
              'bezplatný průvodce o roli notáře',
              'přímý kontakt pro další kroky'
            ],
        cta: promotePremium ? 'Otevřít premium PDF' : 'Kontaktujte nás',
        closing: promotePremium
          ? 'K materiálu se můžete vrátit kdykoli později.'
          : 'Když budete chtít, odpovězte na tento e-mail nebo nás kontaktujte přes web a pomůžeme vám určit další kroky.'
      }
    }[safeLanguage];

    return this.sendEmail({
      to: userEmail,
      subject: copy.subject,
      text: this.formatPlainText({
        intro: copy.greeting,
        body: `${copy.intro}\n\n${copy.body}`,
        bullets: copy.bullets,
        url: followUpUrl || '',
        closing: copy.closing
      }),
      html: this.renderShell({
        eyebrow: 'Free PDF follow-up',
        title: copy.title,
        intro: copy.greeting,
        body: `${copy.intro} ${copy.body}`,
        bullets: copy.bullets,
        ctaLabel: followUpUrl ? copy.cta : null,
        ctaUrl: followUpUrl,
        closing: copy.closing
      })
    });
  }

  async sendFollowUpEmail({ userEmail, userName, daysSinceRegistration }) {
    const propertiesUrl = this.buildUrl('/properties');
    const subject = 'How is your Italy property search going?';
    const intro = `Hi ${userName}, it has been ${daysSinceRegistration} days since you joined Domy v Itálii.`;
    const body =
      'If you want to keep moving, review the latest properties, refine your criteria, and shortlist only the listings worth deeper checks.';

    return this.sendEmail({
      to: userEmail,
      subject,
      text: this.formatPlainText({
        intro,
        body,
        bullets: [
          'review the newest listings',
          'save or refine your search criteria',
          'shortlist only the properties worth closer checks'
        ],
        url: propertiesUrl || 'Log in to continue your search.',
        closing: 'If you need help evaluating the next step, write to us and we will point you in the right direction.'
      }),
      html: this.renderShell({
        eyebrow: `Follow-up after ${daysSinceRegistration} days`,
        title: 'Keep your search moving',
        intro,
        body,
        bullets: [
          'review the newest listings',
          'save or refine your search criteria',
          'shortlist only the properties worth closer checks'
        ],
        ctaLabel: propertiesUrl ? 'Continue your search' : null,
        ctaUrl: propertiesUrl,
        closing: 'If you need help evaluating the next step, write to us and we will point you in the right direction.'
      })
    });
  }

  async sendLeadConfirmEmail({ userEmail, confirmUrl, unsubscribeUrl, assetLabel }) {
    const subject = 'Potvrďte svůj e-mail a stáhněte si PDF zdarma';
    const safeUnsubscribeUrl = this.escapeHtml(unsubscribeUrl);
    const closingHtml = `Pokud jste o PDF nežádali nebo už další e-maily nechcete, <a href="${safeUnsubscribeUrl}">odhlaste se jedním klikem</a>.`;

    return this.sendEmail({
      to: userEmail,
      subject,
      text: this.formatPlainText({
        intro: 'Děkujeme za váš zájem.',
        body: `Kliknutím na odkaz potvrďte svůj e-mail a stáhněte si PDF „${assetLabel}“.`,
        url: confirmUrl,
        closing: `Odhlášení jedním klikem: ${unsubscribeUrl}`
      }),
      html: this.renderShell({
        eyebrow: 'PDF zdarma',
        title: subject,
        intro: 'Děkujeme za váš zájem.',
        body: `Kliknutím níže potvrďte svůj e-mail a stáhněte si PDF „${this.escapeHtml(assetLabel)}“.`,
        ctaLabel: 'Potvrdit e-mail a stáhnout PDF',
        ctaUrl: this.escapeHtml(confirmUrl),
        closing: closingHtml
      })
    });
  }

  async sendLeadAssetEmail({ userEmail, downloadUrl, unsubscribeUrl, assetLabel }) {
    const subject = 'Vaše PDF zdarma je připravené ke stažení';
    const safeUnsubscribeUrl = this.escapeHtml(unsubscribeUrl);
    const closingHtml = `Odkaz je platný 1 hodinu. Z odběru se můžete <a href="${safeUnsubscribeUrl}">odhlásit jedním klikem</a>.`;

    return this.sendEmail({
      to: userEmail,
      subject,
      text: this.formatPlainText({
        intro: 'Váš e-mail je potvrzený.',
        body: `PDF „${assetLabel}“ si stáhněte pomocí odkazu níže. Odkaz je platný 1 hodinu.`,
        url: downloadUrl,
        closing: `Odhlášení jedním klikem: ${unsubscribeUrl}`
      }),
      html: this.renderShell({
        eyebrow: 'PDF zdarma',
        title: subject,
        intro: 'Váš e-mail je potvrzený.',
        body: `PDF „${this.escapeHtml(assetLabel)}“ si stáhněte pomocí tlačítka níže.`,
        ctaLabel: 'Stáhnout PDF',
        ctaUrl: this.escapeHtml(downloadUrl),
        closing: closingHtml
      })
    });
  }

  // Short notice about a new message from Lucie / Luca in the client zone.
  // The message itself is only shown after sign-in (/dashboard).
  async sendClientMessageNotification({ userEmail, authorKind }) {
    const dashboardUrl = this.buildUrl('/dashboard');
    const subject = 'Máte novou zprávu';
    const who = {
      lucie: 'Lucie vám napsala',
      luca: 'Luca vám napsal'
    }[authorKind] || 'Lucie a Luca vám napsali';
    const intro = `${who} zprávu v klientské zóně.`;

    return this.sendEmail({
      to: userEmail,
      subject,
      text: this.formatPlainText({
        intro,
        url: dashboardUrl || undefined
      }),
      html: this.renderShell({
        eyebrow: 'Klientská zóna',
        title: subject,
        intro: this.escapeHtml(intro),
        ctaLabel: dashboardUrl ? 'Zobrazit zprávu' : null,
        ctaUrl: dashboardUrl
      })
    });
  }
}

export default new EmailService();
