// ─────────────────────────────────────────────────────────────
//  Edit this file to change everything shown on the site.
//  Years are numbers; use `to: null` for "Present".
//  Every `links` list takes { label, url } pairs and shows as buttons.
// ─────────────────────────────────────────────────────────────
export const CONFIG = {
  name: 'Abhinav Khanna',
  tagline: 'Lead Security Engineer · AppSec, Mobile & Browser Extension Security · Black Hat & DEF CON speaker',
  outroText: 'Eight years of breaking things so they can be built safer — from consulting to leading security engineering.',

  links: [
    { label: 'GitHub',   url: 'https://github.com/infosecak' },
    { label: 'LinkedIn', url: 'https://www.linkedin.com/in/abhinav-khanna-a2633b114/' },
    { label: 'Email',    url: 'mailto:akhanna.work@icloud.com' },
  ],

  companies: [
    {
      name: 'eSec Forte Technologies', arriveBy: 'walk', short: 'eSec Forte', sub: '', color: '#ff8a3d',
      from: 2018, to: 2022,
      roles: [
        { title: 'Infosec Consultant',         from: 2018, to: 2021 },
        { title: 'Senior Associate – Infosec', from: 2021, to: 2022 },
      ],
      highlights: [],
    },
    {
      name: 'NotSoSecure', arriveBy: 'auto', short: 'NotSoSecure', sub: 'a Claranet company', color: '#c084fc',
      from: 2022, to: 2024,
      roles: [
        { title: 'Security Consultant',        from: 2022, to: 2023 },
        { title: 'Senior Security Consultant', from: 2023, to: 2024 },
      ],
      highlights: [],
    },
    {
      name: 'S&P Global', arriveBy: 'suv', office: 'meeting' /* leading a team; others default to 'desk' */, short: 'S&P Global', sub: '', color: '#ef4444',
      from: 2024, to: 2026,
      roles: [
        { title: 'Manager Information Security', from: 2024, to: 2026 },
      ],
      highlights: [],
    },
    {
      name: 'HighLevel', arriveBy: 'suv', short: 'HighLevel', sub: '', color: '#3b82f6',
      from: 2026, to: null,
      roles: [
        { title: 'Lead Security Engineer', from: 2026, to: null },
      ],
      highlights: [],
    },
  ],

  // How you get to each place: 'walk' | 'auto' | 'suv'  (set per company via `arriveBy`)
  homeArriveBy: 'suv',
  vehicles: {
    auto:      { label: 'Auto' },
    suv:       { label: 'Grand Vitara', color: '#f4f5f6', handover: 'New car day: picking up my Grand Vitara' },
  },

  // Where every flight starts and returns to.
  homeBase: { label: 'Home · Gurugram', lat: 28.46, lon: 77.03 },

  // Conference trips. `during` must match a company's `name` or `short`;
  // trips play while you're at that company, in year order.
  conferences: [
    { name: 'BSides Dundee', year: 2022, city: 'Dundee, Scotland', lat: 56.46, lon: -2.97, during: 'NotSoSecure', color: '#22d3ee',
      talk: 'API Security From The Lens Of An AppSec Engineer',
      links: [{ label: 'Watch the talk', url: 'https://www.youtube.com/watch?v=YK6T54KoMeM' }] },
    { name: 'Black Hat MEA', year: 2023, city: 'Riyadh, Saudi Arabia', lat: 24.71, lon: 46.68, during: 'NotSoSecure', color: '#facc15',
      talk: 'DVBE – Damn Vulnerable Browser Extension (Arsenal)',
      links: [{ label: 'LinkedIn post', url: 'https://www.linkedin.com/posts/abhinav-khanna-a2633b114_blackhatmea-blackhatmea2023-blackhat-ugcPost-7132276154945724416-wFxC/' }] },
    { name: 'Black Hat Asia', year: 2024, city: 'Singapore', lat: 1.35, lon: 103.82, during: 'NotSoSecure', color: '#facc15',
      talk: 'DVBE – Unfold the Risks for Your Browser Supplements (Arsenal)',
      links: [{ label: 'Black Hat Asia page', url: 'https://blackhat.com/archive/asia/2024/arsenal/schedule/#damn-vulnerable-browser-extension-dvbe---unfold-the-risks-for-your-browser-supplements-37148' }] },
    { name: 'Black Hat Europe', year: 2024, city: 'London, UK', lat: 51.51, lon: -0.13, during: 'S&P Global', color: '#facc15',
      talk: 'DVBE – Damn Vulnerable Browser Extension',
      links: [{ label: 'DVBE on GitHub', url: 'https://github.com/infosecak/DVBE' }] },
    { name: 'Black Hat USA & DEF CON', year: 2025, city: 'Las Vegas, USA', lat: 36.17, lon: -115.14, during: 'S&P Global', color: '#f472b6',
      talk: 'DVBE – Unmask the Risks of Your Browser Supplements (Black Hat Arsenal & DEF CON 33)',
      links: [
        { label: 'Black Hat USA page', url: 'https://blackhat.com/archive/usa/2025/arsenal/schedule/#damn-vulnerable-browser-extension-dvbe-unmask-the-risks-of-your-browser-supplements-45197' },
        { label: 'DEF CON 33 talk', url: 'https://infocondb.org/con/def-con/def-con-33/dvbe-damn-vulnerable-browser-extension' },
      ] },
    { name: 'DEF CON', year: 2026, city: 'Las Vegas, USA', lat: 36.17, lon: -115.14, during: 'S&P Global', color: '#f472b6',
      talk: 'Layers – browser extension vulnerability scanner',
      links: [{ label: 'Layers on GitHub', url: 'https://github.com/infosecak/layers' }] },
  ],

  // ── Home: the last stop. Posters, framed certs, and a desk where you build your tools. ──
  // Each CVE links to NVD automatically; set `link` to point at your own writeup instead.
  // Optional: `product`, `severity` (Critical | High | Medium | Low) — shown on the poster if set.
  cves: [
    { id: 'CVE-2025-27425', vendor: 'Mozilla', product: 'Firefox for iOS', year: 2025,
      link: 'https://khannaabhinav.medium.com/cve-2025-27425-scan-click-compromise-the-hidden-danger-in-firefoxs-qr-code-handling-1afc1b68290a' },
    { id: 'CVE-2021-40126', vendor: 'Cisco', year: 2021 },
    { id: 'CVE-2021-1474', vendor: 'Cisco', year: 2021 },
    { id: 'CVE-2021-1475', vendor: 'Cisco', year: 2021 },
    { id: 'CVE-2021-1221', vendor: 'Cisco', year: 2021 },
    { id: 'CVE-2021-1350', vendor: 'Cisco', year: 2021 },
    { id: 'CVE-2019-16954', vendor: 'ManageEngine', year: 2019 },
    { id: 'CVE-2019-16962', vendor: 'ManageEngine', year: 2019 },
    { id: 'CVE-2019-16955', vendor: 'SolarWinds', year: 2019 },
    { id: 'CVE-2019-16956', vendor: 'SolarWinds', year: 2019 },
    { id: 'CVE-2019-16957', vendor: 'SolarWinds', year: 2019 },
    { id: 'CVE-2019-16958', vendor: 'SolarWinds', year: 2019 },
    { id: 'CVE-2019-16959', vendor: 'SolarWinds', year: 2019 },
    { id: 'CVE-2019-16960', vendor: 'SolarWinds', year: 2019 },
    { id: 'CVE-2019-16961', vendor: 'SolarWinds', year: 2019 },
  ],

  certifications: [
    { code: 'CRTP',   name: 'Certified Red Team Professional',               issuer: 'Altered Security' },
    { code: 'eMAPT',  name: 'Mobile Application Penetration Tester',         issuer: 'eLearnSecurity / INE' },
    { code: 'eWPTX',  name: 'Web Application Penetration Tester eXtreme',    issuer: 'eLearnSecurity / INE' },
    { code: 'CEH',    name: 'Certified Ethical Hacker',                      issuer: 'EC-Council' },
    { code: 'AZ-900', name: 'Azure Fundamentals',                            issuer: 'Microsoft' },
  ],

  tools: [
    { name: 'DVBE', tagline: 'Damn Vulnerable Browser Extension', color: '#f472b6',
      description: 'An intentionally vulnerable Chrome extension for learning how browser extensions get exploited and how to build them securely. Shown at Black Hat MEA 2023 (Arsenal) and DEF CON 33.',
      tags: ['Browser extensions', 'Training', 'Open source'],
      links: [{ label: 'GitHub', url: 'https://github.com/infosecak/DVBE' }] },
    { name: 'Layers', tagline: 'Browser extension vulnerability scanner', color: '#38f2c4',
      description: 'Open-source scanner that finds security issues in browser extensions.',
      tags: ['Scanner', 'Browser extensions', 'Open source'],
      links: [{ label: 'GitHub', url: 'https://github.com/infosecak/layers' }] },
    { name: 'apkharbor', tagline: '', color: '#a3e635',
      description: '',
      tags: ['Android'],
      links: [] },
  ],

  // Shown on the blog screen at the desk.
  blogs: [
    { title: "CVE-2025-27425 :: Scan, Click, Compromise: The Hidden Danger in Firefox's QR Code Handling", date: 'Apr 2025',
      url: 'https://khannaabhinav.medium.com/cve-2025-27425-scan-click-compromise-the-hidden-danger-in-firefoxs-qr-code-handling-1afc1b68290a' },
    { title: 'Change Management and Cyber Security for Dummies', date: 'Mar 2025',
      url: 'https://khannaabhinav.medium.com/change-management-and-cyber-security-for-dummies-842a44bdf955' },
  ],
  blogLinks: [{ label: 'All posts on Medium', url: 'https://khannaabhinav.medium.com/' }],
};
