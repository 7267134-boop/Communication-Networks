/**
 * ==============================================================================
 * course-modals.js — מנוע ההדרכה והפצת הקורס
 * רשתות תקשורת מחשבים (20948 / 20582) • האוניברסיטה הפתוחה
 * ==============================================================================
 * 1. חלון מדריך ומפת האתר (מוצג אוטומטית בכניסה ראשונה אי-פעם לעמוד הראשי בלבד)
 * 2. חלון שיתוף ומאגר הקורסים (מוצג בעמוד הראשי בלבד החל מ-24 שעות לאחר כניסה ראשונה וכל 5 ימים)
 * מנוהל במלואו באמצעות localStorage ללא איסוף מידע וללא שרת.
 * ==============================================================================
 */

(function () {
    'use strict';

    if (window.__NET_MODALS_INITIALIZED__) return;
    window.__NET_MODALS_INITIALIZED__ = true;

    const COURSE_URL = 'https://communication-networks.pages.dev/';
    const PORTAL_URL = 'https://all-the-courses.pages.dev/';

    const STORAGE_KEYS = {
        FIRST_VISIT: 'net_modal_first_seen_ts',
        WELCOME_SHOWN: 'net_welcome_modal_shown',
        SHARE_LAST_SHOWN: 'net_last_share_popup_ts'
    };

    const ONE_DAY_MS = 24 * 60 * 60 * 1000;
    const FIVE_DAYS_MS = 5 * ONE_DAY_MS;

    let activeWelcomeEscHandler = null;
    let activeShareEscHandler = null;

    function isMainPage() {
        try {
            const pathname = (window.location.pathname || '').toLowerCase().replace(/\\/g, '/');
            if (pathname === '' || pathname === '/' || pathname.endsWith('/')) return true;
            const segments = pathname.split('/').filter(Boolean);
            if (segments.length === 0) return true;
            const lastSegment = segments[segments.length - 1];
            return lastSegment === 'index.html' || lastSegment === 'index.htm' || lastSegment === 'index';
        } catch (e) {
            return false;
        }
    }

    function isStorageAvailable() {
        try {
            const testKey = '__net_ls_test__';
            localStorage.setItem(testKey, '1');
            localStorage.removeItem(testKey);
            return true;
        } catch (e) {
            return false;
        }
    }

    function injectStyles() {
        if (document.getElementById('net-modals-styles')) return;

        const styleEl = document.createElement('style');
        styleEl.id = 'net-modals-styles';
        styleEl.textContent = `
            @keyframes netFadeInBackdrop {
                from { opacity: 0; }
                to { opacity: 1; }
            }
            @keyframes netScaleInModal {
                from { opacity: 0; transform: scale(0.94) translateY(16px); }
                to { opacity: 1; transform: scale(1) translateY(0); }
            }
            @keyframes netToastSlide {
                from { opacity: 0; transform: translate(-50%, -20px); }
                to { opacity: 1; transform: translate(-50%, 0); }
            }

            .net-backdrop {
                position: fixed;
                inset: 0;
                background: rgba(15, 23, 42, 0.72);
                backdrop-filter: blur(4px);
                -webkit-backdrop-filter: blur(4px);
                z-index: 99999;
                display: flex;
                align-items: center;
                justify-content: center;
                padding: 16px;
                opacity: 0;
                animation: netFadeInBackdrop 0.25s ease-out forwards;
                font-family: 'Heebo', 'Rubik', system-ui, -apple-system, sans-serif;
                direction: rtl;
                text-align: right;
                box-sizing: border-box;
                -webkit-font-smoothing: antialiased;
                -moz-osx-font-smoothing: grayscale;
            }
            .net-backdrop * {
                box-sizing: border-box;
            }

            .net-modal-card {
                position: relative;
                width: 100%;
                background: #ffffff;
                color: #0f172a;
                border: 1.5px solid #bae6fd;
                border-radius: 22px;
                box-shadow: 0 24px 54px -12px rgba(15, 23, 42, 0.42), 0 0 28px rgba(2, 132, 199, 0.22);
                display: flex;
                flex-direction: column;
                max-height: 88vh;
                opacity: 0;
                animation: netScaleInModal 0.28s cubic-bezier(0.16, 1, 0.3, 1) forwards;
                overflow: hidden;
            }
            .net-modal-card.welcome-size {
                max-width: 800px;
            }
            .net-modal-card.share-size {
                max-width: 560px;
            }

            .net-close-btn {
                position: absolute;
                top: 14px;
                left: 14px;
                width: 36px;
                height: 36px;
                border-radius: 50%;
                background: #f1f5f9;
                border: 1px solid #cbd5e1;
                color: #334155;
                font-size: 17px;
                font-weight: 700;
                line-height: 1;
                cursor: pointer;
                display: flex;
                align-items: center;
                justify-content: center;
                transition: all 0.2s ease;
                z-index: 10;
            }
            .net-close-btn:hover {
                background: #ef4444;
                color: #ffffff;
                border-color: #ef4444;
                transform: rotate(90deg);
            }

            .net-header {
                padding: 20px 26px 14px 56px;
                border-bottom: 1px solid #bae6fd;
                background: linear-gradient(180deg, #f0f9ff 0%, #ffffff 100%);
                position: relative;
                flex-shrink: 0;
            }
            .net-badge {
                display: inline-flex;
                align-items: center;
                gap: 6px;
                padding: 4px 12px;
                border-radius: 9999px;
                font-size: 12.5px;
                font-weight: 800;
                background: #f0f9ff;
                color: #0369a1;
                border: 1px solid #bae6fd;
                margin-bottom: 8px;
            }
            .net-title {
                margin: 0 0 4px 0;
                font-size: 20px;
                font-weight: 900;
                color: #0369a1;
                line-height: 1.3;
            }
            .net-subtitle {
                margin: 0;
                font-size: 13.5px;
                color: #475569;
                line-height: 1.45;
            }

            .net-body {
                padding: 18px 26px;
                overflow-y: auto;
                -webkit-overflow-scrolling: touch;
                flex-grow: 1;
            }

            .net-guide-card {
                background: linear-gradient(135deg, #f0f9ff 0%, #ffffff 100%);
                border: 1px solid #bae6fd;
                border-radius: 14px;
                padding: 14px 16px;
                margin-bottom: 16px;
            }
            .net-guide-title {
                font-size: 14.5px;
                font-weight: 800;
                color: #0369a1;
                margin-bottom: 4px;
                display: flex;
                align-items: center;
                gap: 8px;
            }
            .net-guide-text {
                font-size: 13.5px;
                color: #334155;
                line-height: 1.55;
                margin: 0;
            }

            .net-acc-container {
                display: flex;
                flex-direction: column;
                gap: 10px;
                margin-bottom: 10px;
            }
            .net-acc-item {
                border: 1.5px solid #e2e8f0;
                background: #ffffff;
                border-radius: 14px;
                transition: border-color 0.2s ease, box-shadow 0.2s ease, background-color 0.2s ease;
                overflow: hidden;
                flex-shrink: 0;
            }
            .net-acc-item:hover {
                border-color: #bae6fd;
                background: #f0f9ff;
                box-shadow: 0 4px 14px rgba(2, 132, 199, 0.16);
            }
            .net-acc-item.open {
                border-color: #0284c7;
                box-shadow: 0 4px 18px rgba(2, 132, 199, 0.18);
                background: #ffffff;
            }
            .net-acc-header {
                width: 100%;
                background: none;
                border: none;
                padding: 13px 16px;
                display: flex;
                align-items: center;
                justify-content: space-between;
                cursor: pointer;
                text-align: right;
                gap: 12px;
                font-family: inherit;
            }
            .net-acc-header-left {
                display: flex;
                align-items: center;
                gap: 12px;
                flex: 1;
                min-width: 0;
            }
            .net-acc-icon {
                font-size: 20px;
                width: 38px;
                height: 38px;
                border-radius: 10px;
                background: #f0f9ff;
                border: 1px solid #bae6fd;
                display: flex;
                align-items: center;
                justify-content: center;
                flex-shrink: 0;
            }
            .net-acc-header-text {
                flex: 1;
                min-width: 0;
            }
            .net-acc-name {
                font-size: 14.5px;
                font-weight: 800;
                color: #0f172a;
                line-height: 1.35;
                margin-bottom: 2px;
            }
            .net-acc-item.open .net-acc-name {
                color: #0369a1;
            }
            .net-acc-snippet {
                font-size: 12.5px;
                color: #64748b;
                line-height: 1.4;
                white-space: nowrap;
                overflow: hidden;
                text-overflow: ellipsis;
            }
            .net-acc-chevron {
                font-size: 12px;
                color: #94a3b8;
                width: 28px;
                height: 28px;
                border-radius: 50%;
                display: flex;
                align-items: center;
                justify-content: center;
                transition: transform 0.25s ease, color 0.2s ease, background 0.2s ease;
                flex-shrink: 0;
            }
            .net-acc-item.open .net-acc-chevron {
                transform: rotate(180deg);
                color: #0284c7;
                background: #f0f9ff;
            }

            .net-acc-content {
                display: none;
                padding: 0 18px 16px 18px;
                animation: netFadeInBackdrop 0.2s ease-out forwards;
            }
            .net-acc-item.open .net-acc-content {
                display: block;
            }
            .net-acc-desc {
                font-size: 13.5px;
                color: #0f172a;
                line-height: 1.65;
                padding-top: 12px;
                border-top: 1px dashed #bae6fd;
            }
            .net-acc-desc code {
                background: #f1f5f9;
                padding: 1px 5px;
                border-radius: 5px;
                font-size: 12px;
                color: #0f172a;
                direction: ltr;
                unicode-bidi: isolate;
            }
            .net-acc-tags {
                display: flex;
                flex-wrap: wrap;
                gap: 6px;
                margin: 12px 0 8px 0;
            }
            .net-tag {
                font-size: 11.5px;
                font-weight: 700;
                background: #f0f9ff;
                color: #0369a1;
                border: 1px solid #bae6fd;
                padding: 2px 10px;
                border-radius: 9999px;
            }
            .net-acc-action-btn {
                display: inline-flex;
                align-items: center;
                gap: 6px;
                font-size: 12.5px;
                font-weight: 800;
                color: #ffffff;
                background: #0284c7;
                padding: 7px 14px;
                border-radius: 9px;
                text-decoration: none;
                margin-top: 6px;
                transition: background 0.15s ease, transform 0.15s ease;
            }
            .net-acc-action-btn:hover {
                background: #0369a1;
                transform: translateX(-2px);
            }

            .net-footer {
                padding: 14px 26px;
                border-top: 1px solid #e2e8f0;
                background: #f8fafc;
                display: flex;
                align-items: center;
                justify-content: space-between;
                gap: 12px;
                flex-wrap: wrap;
                flex-shrink: 0;
            }
            .net-footer-notice {
                font-size: 12.5px;
                color: #475569;
                font-weight: 600;
                line-height: 1.45;
                flex: 1;
                min-width: 200px;
            }
            .net-btn-row {
                display: flex;
                gap: 8px;
                align-items: center;
            }
            .net-btn-primary {
                background: #0284c7;
                color: #ffffff;
                border: none;
                padding: 8px 18px;
                border-radius: 10px;
                font-size: 13.5px;
                font-weight: 800;
                cursor: pointer;
                display: inline-flex;
                align-items: center;
                justify-content: center;
                gap: 6px;
                text-decoration: none;
                transition: background 0.15s ease, transform 0.15s ease;
            }
            .net-btn-primary:hover {
                background: #0369a1;
                transform: translateY(-1px);
            }
            .net-btn-secondary {
                background: #ffffff;
                border: 1.5px solid #cbd5e1;
                color: #334155;
                padding: 8px 14px;
                border-radius: 10px;
                font-size: 13px;
                font-weight: 700;
                cursor: pointer;
                display: inline-flex;
                align-items: center;
                justify-content: center;
                gap: 6px;
                text-decoration: none;
                transition: all 0.15s ease;
            }
            .net-btn-secondary:hover {
                background: #f1f5f9;
                border-color: #94a3b8;
            }
            .net-btn-success {
                background: #10b981 !important;
                border-color: #10b981 !important;
                color: #ffffff !important;
            }

            .net-share-box {
                background: #f0f9ff;
                border: 1.5px solid #bae6fd;
                border-radius: 14px;
                padding: 14px 16px;
                margin-bottom: 14px;
            }
            .net-share-text {
                margin: 0;
                font-size: 13.5px;
                color: #1e293b;
                line-height: 1.6;
                font-weight: 600;
            }
            .net-share-hub-card {
                display: flex;
                align-items: center;
                justify-content: space-between;
                gap: 14px;
                padding: 14px 16px;
                background: linear-gradient(135deg, #f0fdf4 0%, #dcfce7 100%);
                border: 1.5px solid #bbf7d0;
                border-radius: 14px;
                flex-wrap: wrap;
            }
            .net-hub-btn {
                padding: 8px 16px;
                background: #16a34a;
                color: #ffffff;
                text-decoration: none;
                border-radius: 10px;
                font-weight: 800;
                font-size: 13px;
                display: inline-flex;
                align-items: center;
                gap: 6px;
                box-shadow: 0 4px 12px rgba(22, 163, 74, 0.25);
                white-space: nowrap;
                transition: background 0.15s ease, transform 0.15s ease;
            }
            .net-hub-btn:hover {
                background: #15803d;
                transform: translateY(-1px);
            }

            .net-toast {
                position: fixed;
                top: 24px;
                left: 50%;
                transform: translateX(-50%);
                background: #0f172a;
                color: #ffffff;
                padding: 11px 22px;
                border-radius: 9999px;
                font-size: 13.5px;
                font-weight: 700;
                display: flex;
                align-items: center;
                gap: 8px;
                box-shadow: 0 10px 30px rgba(0, 0, 0, 0.35);
                border: 1px solid #0284c7;
                z-index: 100000;
                animation: netToastSlide 0.3s cubic-bezier(0.16, 1, 0.3, 1);
            }

            @media (max-width: 640px) {
                .net-header {
                    padding: 18px 18px 12px 52px;
                }
                .net-title {
                    font-size: 17.5px;
                }
                .net-body {
                    padding: 14px 16px;
                }
                .net-footer {
                    padding: 12px 16px 16px 16px;
                }
                .net-btn-row {
                    flex-direction: column;
                    width: 100%;
                }
                .net-btn-primary, .net-btn-secondary {
                    width: 100%;
                }
            }
        `;
        document.head.appendChild(styleEl);
    }

    function showToast(message, emoji) {
        const existing = document.querySelector('.net-toast');
        if (existing) existing.remove();

        const toast = document.createElement('div');
        toast.className = 'net-toast no-invert';
        toast.innerHTML = `<span>${emoji || '✅'}</span><span>${message}</span>`;
        document.body.appendChild(toast);

        setTimeout(() => {
            toast.style.opacity = '0';
            toast.style.transition = 'opacity 0.25s ease';
            setTimeout(() => toast.remove(), 260);
        }, 3000);
    }

    function copyCourseLink(btnElement) {
        const handleSuccess = () => {
            showToast('הקישור הועתק ללוח: ' + COURSE_URL, '📋');
            if (btnElement) {
                const origHtml = btnElement.innerHTML;
                btnElement.classList.add('net-btn-success');
                btnElement.innerHTML = '<span>✓</span><span>הקישור הועתק!</span>';
                setTimeout(() => {
                    btnElement.classList.remove('net-btn-success');
                    btnElement.innerHTML = origHtml;
                }, 2200);
            }
        };

        if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(COURSE_URL).then(handleSuccess).catch(() => {
                fallbackCopy(COURSE_URL, handleSuccess);
            });
        } else {
            fallbackCopy(COURSE_URL, handleSuccess);
        }
    }

    function fallbackCopy(text, callback) {
        const textArea = document.createElement('textarea');
        textArea.value = text;
        textArea.style.position = 'fixed';
        textArea.style.top = '-9999px';
        textArea.style.left = '-9999px';
        document.body.appendChild(textArea);
        textArea.focus();
        textArea.select();
        try {
            document.execCommand('copy');
            if (callback) callback();
        } catch (e) {
            showToast('הקישור הישיר: ' + text, '🔗');
        }
        document.body.removeChild(textArea);
    }

    function removeWelcomeModal() {
        if (activeWelcomeEscHandler) {
            document.removeEventListener('keydown', activeWelcomeEscHandler);
            activeWelcomeEscHandler = null;
        }
        const existing = document.getElementById('net-welcome-backdrop');
        if (existing) existing.remove();
    }

    function removeShareModal() {
        if (activeShareEscHandler) {
            document.removeEventListener('keydown', activeShareEscHandler);
            activeShareEscHandler = null;
        }
        const existing = document.getElementById('net-share-backdrop');
        if (existing) existing.remove();
    }

    function createWelcomeModal() {
        try { localStorage.setItem(STORAGE_KEYS.WELCOME_SHOWN, 'true'); } catch (e) {}

        injectStyles();
        removeWelcomeModal();

        const backdrop = document.createElement('div');
        backdrop.id = 'net-welcome-backdrop';
        backdrop.className = 'net-backdrop no-invert';

        backdrop.innerHTML = `
            <div class="net-modal-card welcome-size" role="dialog" aria-modal="true" aria-labelledby="net-welcome-title">
                <button type="button" class="net-close-btn" id="net-welcome-close-x" aria-label="סגור חלון">✕</button>

                <div class="net-header">
                    <div class="net-badge">
                        <span>🌐</span>
                        <span>מדריך התמצאות ולמידה בקורס</span>
                    </div>
                    <h2 class="net-title" id="net-welcome-title">רשתות תקשורת מחשבים (20948 / 20582)</h2>
                    <p class="net-subtitle">מפת האתר העדכנית: פרקי הלימוד, סימולציות אינטראקטיביות, תרגול ומאגרי בחינות</p>
                </div>

                <div class="net-body">
                    <div class="net-guide-card">
                        <div class="net-guide-title">
                            <span>🧭</span>
                            <span>ברוכים הבאים! איך מפיקים את המקסימום מהאתר:</span>
                        </div>
                        <p class="net-guide-text">
                            כל אחד מ-5 הכלים והמרכזים מטה סגור ומסודר לנוחיותכם. לחצו על כל סעיף כדי לפתוח פירוט מלא ולקפוץ ישר לחלק הרלוונטי באתר:
                        </p>
                    </div>

                    <div class="net-acc-container">
                        <!-- פריט 1 (סגור בהתחלה) -->
                        <div class="net-acc-item" id="net-acc-1">
                            <button type="button" class="net-acc-header" onclick="window.__netToggleAcc(1)">
                                <div class="net-acc-header-left">
                                    <div class="net-acc-icon">📚</div>
                                    <div class="net-acc-header-text">
                                        <div class="net-acc-name">1. 7 יחידות הלימוד ו-3 מצבי התצוגה</div>
                                        <div class="net-acc-snippet">כל 7 היחידות (מבוא, פיזית/ערוץ, רשת, תובלה, אפליקציה, אלחוטית, אבטחה) ב-3 מצבי לימוד</div>
                                    </div>
                                </div>
                                <div class="net-acc-chevron">▼</div>
                            </button>
                            <div class="net-acc-content">
                                <div class="net-acc-desc">
                                    כיסוי מלא של <strong>7 יחידות הלימוד</strong> (<code>1.html</code> עד <code>7.html</code>):
                (1) מבוא ומושגים יסודיים ומודל השכבות, (2) השכבה הפיזית ושכבת הערוץ (Ethernet/חלון הזזה), (3) שכבת הרשת (IPv4/IPv6, CIDR וניתוב), (4) שכבת התובלה (UDP, TCP, בקרת עומסים ו-QUIC), (5) שכבת האפליקציה (HTTP, DNS, Email), (6) רשתות אלחוטיות, תקשורת סלולרית וניידות, ו-(7) אבטחת רשתות.
                <div style="background: #f0f9ff; border: 1.5px solid #bae6fd; border-radius: 12px; padding: 10px 14px; margin-top: 8px;">
                    <strong style="color: #0369a1; font-size: 13px; display: block; margin-bottom: 4px;">🎚️ 3 מצבי התצוגה בכל פרק + דף נוסחאות ומילון מושגים:</strong>
                    <span style="font-size: 12.5px; color: #1e293b;"><strong>📚 מעמיק</strong> (פירוט מלא ומעבדות) • <strong>📖 בסיסי</strong> (עקרונות ונוסחאות ליבה) • <strong>⚡ מהיר</strong> (שליפה זריזה למבחן).</span>
                </div>
                                </div>
                                <div class="net-acc-tags">
                                    <span class="net-tag">7 יחידות מלאות</span>
                                    <span class="net-tag">3 מצבי לימוד</span>
                                    <span class="net-tag">דף נוסחאות ומילון</span>
                                </div>
                                <a href="1.html" class="net-acc-action-btn">
                                    <span>כניסה ליחידה 1: מבוא ומודל השכבות</span>
                                    <span>←</span>
                                </a>
                            </div>
                        </div>

                        <!-- פריט 2 (סגור בהתחלה) -->
                        <div class="net-acc-item" id="net-acc-2">
                            <button type="button" class="net-acc-header" onclick="window.__netToggleAcc(2)">
                                <div class="net-acc-header-left">
                                    <div class="net-acc-icon">🌊</div>
                                    <div class="net-acc-header-text">
                                        <div class="net-acc-name">2. מעל 100 סימולטורים ומעבדות רשת חיות</div>
                                        <div class="net-acc-snippet">סימולטור 10 טופולוגיות בדף הבית + מעבדות L/R, חלון הזזה, CIDR, IPv4 ו-TCP</div>
                                    </div>
                                </div>
                                <div class="net-acc-chevron">▼</div>
                            </button>
                            <div class="net-acc-content">
                                <div class="net-acc-desc">
                                    למעלה מ-100 מעבדות אינטראקטיביות להמחשת תעבורה ופרוטוקולים בזמן אמת:
                <ul style="margin: 6px 0; padding-right: 18px; line-height: 1.6; font-size: 12.5px; color: #1e293b;">
                    <li><strong>🌐 בדף הבית ובפרקים:</strong> סימולטור 10 טופולוגיות אינטראקטיבי בדף הבית, אחסן-והעבר (Store-and-Forward), חלון ההזזה (LAR/LFS/LFR/LAF ו-4 מדיניויות ACK), סחיפת שעון, מעגלים וירטואליים (VC), חוקר כותרת IPv4 ו-TTL/Checksum, מחשבוני CIDR ובקרת עומסים ב-TCP.</li>
                    <li><strong>💡 איך לתרגל:</strong> שנו גדלי חלון, קצבי L/R ופרמטרי ניתוב כדי לבדוק מקרי קצה בבחינה.</li>
                </ul>
                                </div>
                                <div class="net-acc-tags">
                                    <span class="net-tag">100+ סימולטורים</span>
                                    <span class="net-tag">חלון הזזה ו-TCP</span>
                                    <span class="net-tag">IPv4 ו-CIDR</span>
                                </div>
                                <a href="1.html" class="net-acc-action-btn">
                                    <span>למעבדות ביחידה הראשונה</span>
                                    <span>←</span>
                                </a>
                            </div>
                        </div>

                        <!-- פריט 3 (סגור בהתחלה) -->
                        <div class="net-acc-item" id="net-acc-3">
                            <button type="button" class="net-acc-header" onclick="window.__netToggleAcc(3)">
                                <div class="net-acc-header-left">
                                    <div class="net-acc-icon">🎯</div>
                                    <div class="net-acc-header-text">
                                        <div class="net-acc-name">3. תרגול שאלות ❓, אמריקאיות וניתוח מסיחים</div>
                                        <div class="net-acc-snippet">שאלות הכוונה ❓ לצד כל נושא, פתרונות מדורגים, שאלות אמריקאיות ופירוק מסיחים</div>
                                    </div>
                                </div>
                                <div class="net-acc-chevron">▼</div>
                            </button>
                            <div class="net-acc-content">
                                <div class="net-acc-desc">
                                    תרגול אקטיבי משולב לאורך כל יחידות הלימוד:
                <ul style="margin: 6px 0; padding-right: 18px; line-height: 1.6; font-size: 12.5px; color: #1e293b;">
                    <li><strong>❓ שאלות הכוונה ותרגול (Active Recall):</strong> לצד תתי-הסעיפים בכל פרק מוטמע כפתור ❓ לבדיקה עצמית מידית.</li>
                    <li><strong>🎚️ פתרונות מדורגים וניתוח מסיחים:</strong> שלבי רמז/שלד/פתרון מלא לצד פירוק מסיחים בשאלות רב-ברירה (למה כל מסיח מטעה ואיפה מלכודת החישוב).</li>
                </ul>
                                </div>
                                <div class="net-acc-tags">
                                    <span class="net-tag">שאלות ❓</span>
                                    <span class="net-tag">ניתוח מסיחים</span>
                                    <span class="net-tag">פתרונות מדורגים</span>
                                </div>
                                <a href="1.html" class="net-acc-action-btn">
                                    <span>לתרגול ביחידות</span>
                                    <span>←</span>
                                </a>
                            </div>
                        </div>

                        <!-- פריט 4 (סגור בהתחלה) -->
                        <div class="net-acc-item" id="net-acc-4">
                            <button type="button" class="net-acc-header" onclick="window.__netToggleAcc(4)">
                                <div class="net-acc-header-left">
                                    <div class="net-acc-icon">📑</div>
                                    <div class="net-acc-header-text">
                                        <div class="net-acc-name">4. מאגר 32 הבחינות, 239 השאלות, נוסחאות ו-Google Drive</div>
                                        <div class="net-acc-snippet">32 מבחנים (239 שאלות, כולל 2026ג), טיימר, מצב מיקוד, מחברת נוסחאות ו-585 קישורי דרייב</div>
                                    </div>
                                </div>
                                <div class="net-acc-chevron">▼</div>
                            </button>
                            <div class="net-acc-content">
                                <div class="net-acc-desc">
                                    מרכז הכנה מקיף לבחינת הגמר ברשתות תקשורת:
                <ul style="margin: 6px 0; padding-right: 18px; line-height: 1.6; font-size: 12.5px; color: #1e293b;">
                    <li><strong>📝 32 מבחנים ו-239 שאלות:</strong> כולל מועדי אמת 2026א–2026ג, סימולציות חדשות 2026 ובחינות לדוגמה (5–18) — עם סינון מתקדם לפי נושא, רמה וסוג שאלה.</li>
                    <li><strong>🎯 מצב מיקוד וטיימר + כלי עזר מובנים:</strong> תרגול שאלה-אחר-שאלה עם שעון עצר, <strong>מחברת נוסחאות ותרשימים (יחידות 1–7)</strong>, מילון מושגים ומדריכי פתרון.</li>
                    <li><strong>📁 585 קישורי Google Drive:</strong> שאלונים רשמיים, פתרונות ומחברות בחינה מצטיינות.</li>
                </ul>
                                </div>
                                <div class="net-acc-tags">
                                    <span class="net-tag">32 מבחנים • 239 שאלות</span>
                                    <span class="net-tag">טיימר ומצב מיקוד</span>
                                    <span class="net-tag">585 קישורי Google Drive</span>
                                </div>
                                <a href="exams.html" class="net-acc-action-btn">
                                    <span>למאגר 32 הבחינות והנוסחאות</span>
                                    <span>←</span>
                                </a>
                            </div>
                        </div>

                        <!-- פריט 5 (סגור בהתחלה) -->
                        <div class="net-acc-item" id="net-acc-5">
                            <button type="button" class="net-acc-header" onclick="window.__netToggleAcc(5)">
                                <div class="net-acc-header-left">
                                    <div class="net-acc-icon">📝</div>
                                    <div class="net-acc-header-text">
                                        <div class="net-acc-name">5. סיכום הקורס, ספר הלימוד המלא ועוזר AI</div>
                                        <div class="net-acc-snippet">מחברת סיכום ליחידות 1–8 וריכוז נוסחאות + ספר הלימוד המלא (full_book.html) ועוזר AI</div>
                                    </div>
                                </div>
                                <div class="net-acc-chevron">▼</div>
                            </button>
                            <div class="net-acc-content">
                                <div class="net-acc-desc">
                                    שני מאגרי סיכום וקריאה מקיפים לצד תמיכה חכמה:
                <ul style="margin: 6px 0; padding-right: 18px; line-height: 1.6; font-size: 12.5px; color: #1e293b;">
                    <li><strong>📝 <a href="summary.html" style="color: #0284c7; font-weight: 700; text-decoration: underline;">סיכום הקורס המקיף (summary.html)</a>:</strong> סיכום ממוקד של יחידות 1–7, יחידה 8 (ענן, CDN, SDN ו-AI להעשרה), וריכוז נוסחאות ומתכוני פתרון למבחן.</li>
                    <li><strong>📖 <a href="full_book.html" style="color: #0284c7; font-weight: 700; text-decoration: underline;">ספר הלימוד המלא (full_book.html)</a>:</strong> מהדורה מלאה ומפורטת של הספר "רשתות מחשבים: גישה מערכתית" לקריאה עמוקה וחיפוש.</li>
                    <li><strong>🤖 עוזר AI מובנה:</strong> זמין בכל עמוד באתר למענה מהיר על חישובי תתי-רשתות, זמנים ופרוטוקולים.</li>
                </ul>
                                </div>
                                <div class="net-acc-tags">
                                    <span class="net-tag">סיכום ונוסחאות</span>
                                    <span class="net-tag">ספר הלימוד המלא</span>
                                    <span class="net-tag">עוזר AI מובנה</span>
                                </div>
                                <a href="summary.html" class="net-acc-action-btn">
                                    <span>לסיכום הקורס המקיף</span>
                                    <span>←</span>
                                </a>
                            </div>
                        </div>
                    </div>
                </div>

                <div class="net-footer">
                    <div class="net-footer-notice">
                        💬 מכירים חברים שלומדים את הקורס? נשמח שתשתפו אותם בקישור הישיר לאתר.
                    </div>
                    <div class="net-btn-row">
                        <button type="button" class="net-btn-secondary" id="net-welcome-copy-btn">
                            📋 העתקת קישור לאתר
                        </button>
                        <button type="button" class="net-btn-primary" id="net-welcome-start-btn">
                            🚀 הבנתי, בואו נתחיל
                        </button>
                    </div>
                </div>
            </div>
        `;

        document.body.appendChild(backdrop);

        const closeBtnX = document.getElementById('net-welcome-close-x');
        const startBtn = document.getElementById('net-welcome-start-btn');
        const copyBtn = document.getElementById('net-welcome-copy-btn');

        if (closeBtnX) closeBtnX.addEventListener('click', window.closeCourseWelcomeModal);
        if (startBtn) startBtn.addEventListener('click', window.closeCourseWelcomeModal);
        if (copyBtn) {
            copyBtn.addEventListener('click', function () {
                copyCourseLink(this);
            });
        }

        backdrop.addEventListener('click', (e) => {
            if (e.target === backdrop) window.closeCourseWelcomeModal();
        });

        activeWelcomeEscHandler = (e) => {
            if (e.key === 'Escape') window.closeCourseWelcomeModal();
        };
        document.addEventListener('keydown', activeWelcomeEscHandler);
    }

    function createShareModal() {
        injectStyles();
        removeShareModal();

        const backdrop = document.createElement('div');
        backdrop.id = 'net-share-backdrop';
        backdrop.className = 'net-backdrop no-invert';

        backdrop.innerHTML = `
            <div class="net-modal-card share-size" role="dialog" aria-modal="true" aria-labelledby="net-share-title">
                <button type="button" class="net-close-btn" id="net-share-close-x" aria-label="סגור חלון">✕</button>

                <div class="net-header">
                    <div class="net-badge">
                        <span>💙</span>
                        <span>לומדים ונהנים? עוזרים גם לחברים!</span>
                    </div>
                    <h2 class="net-title" id="net-share-title">נהנים מהלימוד ברשתות תקשורת? שתפו והמליצו! 😊</h2>
                    <p class="net-subtitle">שיתוף קורס רשתות תקשורת מחשבים (20948) ומאגר הקורסים החינמי</p>
                </div>

                <div class="net-body">
                    <div class="net-share-box">
                        <p class="net-share-text">מאגר הקורסים והסיכומים שלנו מתעדכן באופן שוטף לרווחת הסטודנטים. אם האתר עוזר לכם להבין את מודל השכבות, IP/CIDR, חלון ההזזה של TCP ופרוטוקולי האפליקציה — נשמח שתשתפו את הקישור הישיר עם חברים!</p>
                    </div>

                    <div style="background: #ffffff; border: 1.5px solid #cbd5e1; border-radius: 14px; padding: 12px 14px; margin-bottom: 14px;">
                        <label for="net-share-link-input" style="display: block; font-size: 13px; font-weight: 800; color: #0f172a; margin-bottom: 8px;">
                            📋 קישור ישיר לאתר (נטו קישור):
                        </label>
                        <div style="display: flex; gap: 8px; align-items: center;">
                            <input id="net-share-link-input" type="text" readonly value="https://communication-networks.pages.dev/"
                                style="flex: 1; padding: 9px 12px; border: 1.5px solid #94a3b8; border-radius: 8px; font-size: 12.5px; background: #f8fafc; color: #0f172a; direction: ltr; text-align: left; font-family: monospace; font-weight: 600; outline: none;">
                            <button type="button" class="net-btn-primary" id="net-share-copy-btn" style="padding: 9px 15px; font-size: 13px; white-space: nowrap;">
                                <span>📋</span>
                                <span>העתק קישור</span>
                            </button>
                        </div>
                    </div>

                    <div class="net-share-hub-card">
                        <div style="flex: 1; min-width: 210px;">
                            <h4 style="margin: 0; font-size: 14px; font-weight: 800; color: #166534;">
                                🌐 מחפשים קורסים נוספים במדעי המחשב ומתמטיקה?
                            </h4>
                            <p style="margin: 4px 0 0 0; font-size: 12.5px; color: #15803d; line-height: 1.45;">
                                כל 11 הקורסים בפורטל הראשי: מתמטיקה (אינפי 1–2, ליניארית 1–2), שפות תכנות, OOP, מודלים חישוביים, בינה מלאכותית, מערכות הפעלה, רשתות וסייבר!
                            </p>
                        </div>
                        <a href="https://all-the-courses.pages.dev/" target="_blank" rel="noopener noreferrer" class="net-hub-btn">
                            <span>למאגר הקורסים הראשי</span>
                            <span>←</span>
                        </a>
                    </div>
                </div>

                <div class="net-footer">
                    <div class="net-footer-notice">
                        הכל פתוח וחינמי לחלוטין לטובת כל הסטודנטים באוניברסיטה הפתוחה.
                    </div>
                    <div class="net-btn-row">
                        <button type="button" class="net-btn-secondary" id="net-share-dismiss-btn">
                            סגור חלון
                        </button>
                    </div>
                </div>
            </div>
        `;

        document.body.appendChild(backdrop);

        const closeBtnX = document.getElementById('net-share-close-x');
        const dismissBtn = document.getElementById('net-share-dismiss-btn');
        const copyBtn = document.getElementById('net-share-copy-btn');

        if (closeBtnX) closeBtnX.addEventListener('click', window.closeCourseShareModal);
        if (dismissBtn) dismissBtn.addEventListener('click', window.closeCourseShareModal);
        if (copyBtn) {
            copyBtn.addEventListener('click', function () {
                const input = document.getElementById('net-share-link-input');
                if (input) {
                    input.select();
                    if (input.setSelectionRange) input.setSelectionRange(0, 99999);
                }
                copyCourseLink(this);
            });
        }

        backdrop.addEventListener('click', (e) => {
            if (e.target === backdrop) window.closeCourseShareModal();
        });

        activeShareEscHandler = (e) => {
            if (e.key === 'Escape') window.closeCourseShareModal();
        };
        document.addEventListener('keydown', activeShareEscHandler);
    }

    window.__netToggleAcc = function (index) {
        const item = document.getElementById(`net-acc-${index}`);
        if (!item) return;
        const isOpen = item.classList.contains('open');

        document.querySelectorAll('.net-acc-item').forEach(el => {
            if (el !== item) el.classList.remove('open');
        });

        if (isOpen) {
            item.classList.remove('open');
        } else {
            item.classList.add('open');
        }
    };

    window.showCourseWelcomeModal = function () {
        createWelcomeModal();
    };

    window.closeCourseWelcomeModal = function () {
        try { localStorage.setItem(STORAGE_KEYS.WELCOME_SHOWN, 'true'); } catch (e) {}
        if (activeWelcomeEscHandler) {
            document.removeEventListener('keydown', activeWelcomeEscHandler);
            activeWelcomeEscHandler = null;
        }
        const backdrop = document.getElementById('net-welcome-backdrop');
        if (!backdrop) return;
        backdrop.style.opacity = '0';
        backdrop.style.transition = 'opacity 0.22s ease';
        setTimeout(() => {
            if (backdrop.parentNode) backdrop.remove();
        }, 220);
    };

    window.showCourseShareModal = function () {
        createShareModal();
    };

    window.closeCourseShareModal = function () {
        try { localStorage.setItem(STORAGE_KEYS.SHARE_LAST_SHOWN, Date.now().toString()); } catch (e) {}
        if (activeShareEscHandler) {
            document.removeEventListener('keydown', activeShareEscHandler);
            activeShareEscHandler = null;
        }
        const backdrop = document.getElementById('net-share-backdrop');
        if (!backdrop) return;
        backdrop.style.opacity = '0';
        backdrop.style.transition = 'opacity 0.22s ease';
        setTimeout(() => {
            if (backdrop.parentNode) backdrop.remove();
        }, 220);
    };


    function evaluateTriggers() {
        try {
            if (!isMainPage()) return;
            if (!isStorageAvailable()) return;

            const now = Date.now();
            let firstVisitTs = parseInt(localStorage.getItem(STORAGE_KEYS.FIRST_VISIT) || '0', 10);
            if (!firstVisitTs || isNaN(firstVisitTs)) {
                firstVisitTs = now;
                localStorage.setItem(STORAGE_KEYS.FIRST_VISIT, firstVisitTs.toString());
            }

            const welcomeShown = localStorage.getItem(STORAGE_KEYS.WELCOME_SHOWN) === 'true';

            // תרחיש 1: כניסה ראשונה אי-פעם לעמוד הראשי של האתר בלבד
            if (!welcomeShown) {
                localStorage.setItem(STORAGE_KEYS.WELCOME_SHOWN, 'true');
                setTimeout(() => {
                    createWelcomeModal();
                }, 800);
                return;
            }

            // תרחיש 2: משתמש חוזר (לאחר 24 שעות ומחזורי כל 5 ימים) - בעמוד הראשי בלבד
            const timeSinceFirstVisit = now - firstVisitTs;
            const lastShareTs = parseInt(localStorage.getItem(STORAGE_KEYS.SHARE_LAST_SHOWN) || '0', 10);

            if (timeSinceFirstVisit >= ONE_DAY_MS) {
                const timeSinceLastShare = now - lastShareTs;
                if (!lastShareTs || isNaN(lastShareTs) || timeSinceLastShare >= FIVE_DAYS_MS) {
                    localStorage.setItem(STORAGE_KEYS.SHARE_LAST_SHOWN, now.toString());
                    setTimeout(() => {
                        createShareModal();
                    }, 1200);
                }
            }
        } catch (e) {
            console.error('[netModals] Error evaluating triggers:', e);
        }
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', evaluateTriggers);
    } else {
        evaluateTriggers();
    }
})();
