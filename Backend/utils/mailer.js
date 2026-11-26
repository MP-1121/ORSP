// Backend/utils/mailer.js
function buildOrspEmail({ recipientName, title, badgeText, badgeColor = '#7a0000', intro, details = [], ctaText, ctaUrl }) {
    const frontendUrl = process.env.FRONTEND_URL || 'http://127.0.0.1:5500';
    const buttonUrl = ctaUrl || `${frontendUrl}/index.html`;
    const buttonLabel = ctaText || 'Open TAMIU ORSP Portal';

    const detailRowsHtml = details
        .filter((item) => item && item.value)
        .map(
            (item) => `
            <tr>
                <td style="padding: 8px 12px; border-bottom: 1px solid #e5e7eb; font-weight: 600; color: #374151; width: 34%; font-size: 13px;">${item.label}</td>
                <td style="padding: 8px 12px; border-bottom: 1px solid #e5e7eb; color: #111827; font-size: 13px;">${item.value}</td>
            </tr>`
        )
        .join('');

    const detailsTableHtml = detailRowsHtml
        ? `<table style="width: 100%; border-collapse: collapse; margin: 18px 0; background: #f9fafb; border: 1px solid #e5e7eb; border-radius: 6px;">${detailRowsHtml}</table>`
        : '';

    const detailsPlain = details
        .filter((item) => item && item.value)
        .map((item) => `- ${item.label}: ${item.value}`)
        .join('\n');

    const html = `
    <div style="font-family: 'Segoe UI', Arial, sans-serif; background-color: #f3f4f6; padding: 28px 16px; color: #1f2937;">
        <div style="max-width: 600px; margin: 0 auto; background: #ffffff; border-radius: 8px; overflow: hidden; border: 1px solid #e5e7eb;">
            <div style="background: #7a0000; padding: 20px 26px; border-bottom: 3px solid #c5a059;">
                <div style="font-size: 11px; letter-spacing: 1.4px; color: #f3d28e; font-weight: 700; text-transform: uppercase;">
                    Texas A&amp;M International University
                </div>
                <div style="font-size: 17px; font-weight: 700; color: #ffffff; margin-top: 2px;">
                    Office of Research &amp; Sponsored Projects (ORSP)
                </div>
            </div>

            <div style="padding: 26px;">
                ${badgeText ? `<span style="display: inline-block; background: ${badgeColor}; color: #ffffff; font-size: 11px; font-weight: 700; letter-spacing: 0.6px; padding: 4px 10px; border-radius: 4px; text-transform: uppercase; margin-bottom: 12px;">${badgeText}</span>` : ''}
                <h2 style="margin: 0 0 12px; font-size: 19px; color: #111827;">${title}</h2>
                <p style="margin: 0 0 14px; font-size: 14px; line-height: 1.6; color: #374151;">
                    Dear ${recipientName || 'Portal User'},
                </p>
                <p style="margin: 0 0 16px; font-size: 14px; line-height: 1.6; color: #374151;">
                    ${intro}
                </p>

                ${detailsTableHtml}

                <div style="margin: 24px 0 8px;">
                    <a href="${buttonUrl}" style="display: inline-block; background: #7a0000; color: #ffffff; text-decoration: none; font-size: 14px; font-weight: 600; padding: 11px 22px; border-radius: 6px;">
                        ${buttonLabel}
                    </a>
                </div>
            </div>

            <div style="background: #f9fafb; padding: 16px 26px; border-top: 1px solid #e5e7eb; font-size: 12px; line-height: 1.5; color: #6b7280;">
                <strong style="color: #374151;">Automated Notification — Please Do Not Reply</strong><br>
                This message was generated automatically by the TAMIU ORSP Grant Submission Portal (${process.env.SMTP_USER}). Replies to this email address are not monitored and no response is necessary. If you need assistance, please log in to the portal or contact the ORSP office directly.
            </div>
        </div>
    </div>`;

    const text = [
        'TEXAS A&M INTERNATIONAL UNIVERSITY',
        'Office of Research & Sponsored Projects (ORSP)',
        '------------------------------------------------------------',
        `${title}`,
        '',
        `Dear ${recipientName || 'Portal User'},`,
        '',
        intro.replace(/<[^>]+>/g, ''),
        detailsPlain ? `\n${detailsPlain}` : '',
        '',
        `${buttonLabel}: ${buttonUrl}`,
        '',
        '------------------------------------------------------------',
        'AUTOMATED NOTIFICATION — PLEASE DO NOT REPLY',
        'This message was sent from an unmonitored automated account, and a reply is not necessary. For assistance, please access the TAMIU ORSP Portal or contact the ORSP office directly.'
    ].join('\n');

    return {
        from: `"TAMIU ORSP Notification System" <${process.env.SMTP_USER}>`,
        html,
        text
    };
}

module.exports = { buildOrspEmail };