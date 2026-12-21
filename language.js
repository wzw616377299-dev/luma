// Explicit URLs always win. Only the neutral entry chooses a language.
(() => {
  const base = document.currentScript?.dataset.base || '';
  if (location.pathname !== base + '/') return;
  let preference;
  try { preference = localStorage.getItem('luma.language'); } catch {}
  const english = preference === 'en' ||
    (preference !== 'zh' && !/^zh\b/i.test(navigator.language || 'en'));
  if (english) {
    document.documentElement.setAttribute('data-redirecting', '');
    // This runs before React. Mirror the public campaign rules and refusal
    // fallback in analytics.mjs, without loading any measurement code.
    let refused = false;
    try {
      const choice = localStorage.getItem('luma.analytics.v3') || localStorage.getItem('luma.analytics.v2');
      refused = choice === 'denied' || (!['granted','with-replay'].includes(choice)
        && localStorage.getItem('luma.analytics.v1') === 'denied');
    } catch {}
    const input = new URLSearchParams(location.search);
    const output = new URLSearchParams();
    if (!refused && !base) {
      for (const key of ['utm_source','utm_medium','utm_campaign','utm_content']) {
        const values = input.getAll(key);
        if (values.length === 1 && /^[a-z0-9][a-z0-9_-]{0,59}$/i.test(values[0]) && !/\d{7}/.test(values[0])) output.set(key,values[0]);
      }
    }
    if(input.get('luma_qa')==='1') output.set('luma_qa','1');
    // Only a neutral, direct/external landing is forwarded without a same-site
    // referrer. Manual language switches and other internal links are unchanged.
    if (document.head && (!document.referrer || new URL(document.referrer).origin!==location.origin)) {
      const policy=document.createElement('meta');
      policy.name='referrer';
      policy.content='no-referrer';
      document.head.append(policy);
    }
    const hash = /^#(experience|download|support|features|faq|top|privacy)$/.test(location.hash) ? location.hash : '';
    location.replace(base + '/en/' + (output.toString() ? '?' + output.toString() : '') + hash);
  }
})();
