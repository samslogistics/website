document.addEventListener('DOMContentLoaded', () => {

    // --- Footer Current Year ---
    const currentYearEl = document.getElementById('current-year');
    if (currentYearEl) {
        currentYearEl.textContent = new Date().getFullYear();
    }

    // --- Scroll to Top Control ---
    const scrollToTop = document.getElementById('scroll-to-top');
    if (scrollToTop) {
        const scrollRevealDistance = 400;

        const updateScrollToTop = () => {
            const isVisible = window.scrollY > scrollRevealDistance;
            scrollToTop.classList.toggle('opacity-0', !isVisible);
            scrollToTop.classList.toggle('translate-y-4', !isVisible);
            scrollToTop.classList.toggle('pointer-events-none', !isVisible);
            scrollToTop.classList.toggle('opacity-100', isVisible);
            scrollToTop.classList.toggle('translate-y-0', isVisible);
            scrollToTop.setAttribute('aria-hidden', String(!isVisible));
            scrollToTop.tabIndex = isVisible ? 0 : -1;
        };

        window.addEventListener('scroll', updateScrollToTop, { passive: true });
        // First check waits for the next frame so it does not force the browser to lay the page out twice
        requestAnimationFrame(updateScrollToTop);

        scrollToTop.addEventListener('click', () => {
            window.scrollTo({ top: 0, behavior: 'smooth' });
        });
    }

    // --- Phone numbers: country-code dropdown + number as typed -> "+447903018691" ---
    // Returns '' when the box is empty, null when the number cannot be right.
    // A number typed with + or 00 keeps its own country code; otherwise the leading 0 is dropped and the
    // dropdown's code is put in front (07903 018691 with UK -> +447903018691).
    function phoneFrom(cc, raw) {
        const s = String(raw || '').trim().replace(/[\s().\-]/g, '');
        if (!s) return '';
        if (!/^\+?\d+$/.test(s)) return null;
        let digits;
        if (s.startsWith('+')) digits = s.slice(1);
        else if (s.startsWith('00')) digits = s.slice(2);
        else {
            const code = String(cc || '').replace(/\D/g, '');
            if (!code) return null; // "Other" needs the number typed with + and its country code
            let n = s.startsWith('0') ? s.slice(1) : s;
            if (n.startsWith(code) && n.length - code.length >= 7 && n.length > 10) n = n.slice(code.length);
            else if (code === '1876' && /^876\d{7}$/.test(n)) n = n.slice(3);
            digits = code + n;
        }
        if (digits.startsWith('440')) digits = '44' + digits.slice(3); // +44 (0)7... typed with the trunk zero
        return digits.length >= 8 && digits.length <= 15 ? '+' + digits : null;
    }
    const PHONE_HELP = 'Please check your phone number. Choose your country code and type the number, or start it with + and the country code.';
    const phoneOf = (id) => phoneFrom(document.getElementById(id + '-cc')?.value, document.getElementById(id).value);

    // --- Country-code picker ---
    // A custom list instead of a <select> so each country can show its flag. The flags are images
    // (assets/images/flags.svg) because Windows does not draw flag emoji. The chosen code lives in a hidden
    // input with the same id the old <select> had, so phoneOf() and the forms did not have to change.
    const COUNTRIES = [
        { value: '+44', name: 'UK', show: '+44', flag: 'gb', example: '07123 456789' },
        { value: '+233', name: 'Ghana', show: '+233', flag: 'gh', example: '024 123 4567' },
        { value: '+1876', name: 'Jamaica', show: '+1 876', flag: 'jm', example: '876 555 0123' },
        { value: '+353', name: 'Ireland', show: '+353', flag: 'ie', example: '085 123 4567' },
        { value: '+234', name: 'Nigeria', show: '+234', flag: 'ng', example: '0802 123 4567' },
        { value: '+1', name: 'USA', show: '+1', flag: 'us', example: '(212) 555 0123' },
        { value: '+49', name: 'Germany', show: '+49', flag: 'de', example: '0151 2345678' },
        { value: '', name: 'Other', show: 'type +code', flag: '', example: '+49 151 2345678' },
    ];
    const flagHtml = (flag) => flag
        ? `<svg viewBox="0 0 60 40" class="h-4 w-6 shrink-0 rounded-[3px] ring-1 ring-black/15" aria-hidden="true"><use href="assets/images/flags.svg#${flag}"></use></svg>`
        : '<i class="fa-solid fa-globe w-6 shrink-0 text-center text-gray-500" aria-hidden="true"></i>';

    function initCountryPicker(host) {
        const id = host.dataset.id;
        const wide = host.hasAttribute('data-wide');
        host.className = 'relative shrink-0' + (wide ? ' w-full' : '');
        host.innerHTML = `
            <input type="hidden" id="${id}" value="${COUNTRIES[0].value}">
            <button type="button" aria-haspopup="listbox" aria-expanded="false" aria-label="Country code"
                class="flex min-h-[48px] items-center justify-between gap-2 rounded-xl border-2 border-gray-200 bg-gray-50 px-3 text-sm text-gray-900 focus:border-sams-blue focus:outline-none focus:ring-2 focus:ring-sams-blue/20 ${wide ? 'w-full' : 'w-[7.75rem]'}">
                <span class="flex items-center gap-2" data-cc-current></span>
                <svg viewBox="0 0 10 6" class="h-2 w-2.5 shrink-0 text-gray-500" aria-hidden="true"><path d="M1 1l4 4 4-4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>
            </button>
            <ul role="listbox" tabindex="-1" aria-label="Country code"
                class="absolute left-0 top-full z-30 mt-1 hidden max-h-80 w-60 overflow-auto rounded-xl border border-gray-200 bg-white py-1 text-left shadow-lg"></ul>`;
        const input = host.querySelector('input');
        const button = host.querySelector('button');
        const current = host.querySelector('[data-cc-current]');
        const list = host.querySelector('ul');
        let index = 0;

        COUNTRIES.forEach((c, i) => {
            const li = document.createElement('li');
            li.setAttribute('role', 'option');
            li.tabIndex = -1;
            li.dataset.index = String(i);
            li.className = 'flex cursor-pointer items-center gap-3 px-3 py-2 text-sm text-gray-900 hover:bg-sams-sky focus:bg-sams-sky focus:outline-none aria-selected:font-bold';
            li.innerHTML = `${flagHtml(c.flag)}<span>${c.name}</span><span class="ml-auto text-gray-500">${c.show}</span>`;
            list.appendChild(li);
        });
        const options = [...list.children];

        function select(i) {
            index = i;
            const c = COUNTRIES[i];
            input.value = c.value;
            current.innerHTML = `${flagHtml(c.flag)}<span>${c.value ? c.show : 'Other'}</span>`;
            options.forEach((o, n) => o.setAttribute('aria-selected', String(n === i)));
            const phone = document.getElementById(id.replace(/-cc$/, ''));
            if (phone) phone.placeholder = 'e.g. ' + c.example;
        }
        const isOpen = () => !list.classList.contains('hidden');
        function open() {
            list.classList.remove('hidden');
            button.setAttribute('aria-expanded', 'true');
            options[index].focus();
        }
        function close(focusButton) {
            list.classList.add('hidden');
            button.setAttribute('aria-expanded', 'false');
            if (focusButton) button.focus();
        }

        select(0);
        button.addEventListener('click', () => (isOpen() ? close(false) : open()));
        button.addEventListener('keydown', (e) => {
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); open(); }
        });
        list.addEventListener('click', (e) => {
            const li = e.target.closest('li');
            if (!li) return;
            select(Number(li.dataset.index));
            close(true);
        });
        list.addEventListener('keydown', (e) => {
            const at = options.indexOf(document.activeElement);
            if (e.key === 'ArrowDown') { e.preventDefault(); options[Math.min(at + 1, options.length - 1)].focus(); }
            else if (e.key === 'ArrowUp') { e.preventDefault(); options[Math.max(at - 1, 0)].focus(); }
            else if (e.key === 'Home') { e.preventDefault(); options[0].focus(); }
            else if (e.key === 'End') { e.preventDefault(); options[options.length - 1].focus(); }
            else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (at >= 0) { select(at); close(true); } }
            else if (e.key === 'Escape') { e.preventDefault(); close(true); }
            else if (e.key === 'Tab') close(false);
        });
        document.addEventListener('click', (e) => { if (isOpen() && !host.contains(e.target)) close(false); });
        host.closest('form')?.addEventListener('reset', () => setTimeout(() => { select(0); close(false); }, 0));
    }
    document.querySelectorAll('[data-cc-picker]').forEach(initCountryPicker);

    // --- Contact form (our own backend: POST /api/contact) ---
    const contactForm = document.getElementById('contact-form');
    const contactFormStatus = document.getElementById('contact-form-status');
    const contactSubmit = document.getElementById('contact-submit');

    if (contactForm && contactFormStatus && contactSubmit) {
        const setContactStatus = (message, type) => {
            const colours = { error: 'text-red-600', success: 'text-green-700', info: 'text-gray-600' };
            contactFormStatus.className = 'mt-3 text-center text-sm font-semibold ' + colours[type];
            contactFormStatus.textContent = message;
        };

        // "Clear form" button: the browser empties the fields, we also clear the message under the form.
        contactForm.addEventListener('reset', () => {
            contactFormStatus.className = 'mt-3 hidden text-center text-sm font-semibold';
            contactFormStatus.textContent = '';
        });

        contactForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            if (!contactForm.reportValidity()) return;

            const contactPhone = phoneOf('contact-phone');
            if (contactPhone === null) { setContactStatus(PHONE_HELP, 'error'); return; }

            const value = (id) => document.getElementById(id).value;
            const payload = {
                name: `${value('contact-first-name').trim()} ${value('contact-last-name').trim()}`.trim(),
                email: value('contact-email'),
                phone: contactPhone,
                service: value('contact-service'),
                message: value('contact-message'),
                website: value('contact-website'),
                consent: document.getElementById('contact-consent').checked,
            };

            contactSubmit.disabled = true;
            setContactStatus('Sending message...', 'info');

            try {
                const res = await fetch('/api/contact', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(payload),
                });
                const data = await res.json().catch(() => ({}));
                if (!res.ok) {
                    setContactStatus(data.error || 'Something went wrong. Please try again or call us.', 'error');
                    return;
                }
                contactForm.reset();
                setContactStatus(`Thank you! Your message has been sent (reference ${data.reference}). We will get back to you as soon as possible.`, 'success');
            } catch (error) {
                setContactStatus('Network error. Please check your connection and try again.', 'error');
            } finally {
                contactSubmit.disabled = false;
            }
        });
    }

    // --- Cookie Consent Logic ---
    const cookieBanner = document.getElementById('cookie-banner');
    const cookieAccept = document.getElementById('cookie-accept');
    const cookieReject = document.getElementById('cookie-reject');

    if (cookieBanner && cookieAccept && cookieReject) {
        const consentChoice = localStorage.getItem('sams_cookie_consent');

        if (!consentChoice) {
            cookieBanner.classList.remove('hidden');
            setTimeout(() => {
                cookieBanner.classList.remove('translate-y-full', 'opacity-0');
            }, 150);
        }

        const handleConsent = (choice) => {
            localStorage.setItem('sams_cookie_consent', choice);
            
            cookieBanner.classList.add('translate-y-full', 'opacity-0');
            setTimeout(() => {
                cookieBanner.classList.add('hidden');
            }, 300);
        };

        cookieAccept.addEventListener('click', () => handleConsent('accepted'));
        cookieReject.addEventListener('click', () => handleConsent('essential_only'));
    }

    // --- Mobile Menu Toggle ---
    const btn = document.getElementById('mobile-menu-btn');
    const menu = document.getElementById('mobile-menu');

    if (btn && menu) {
        btn.addEventListener('click', () => {
            menu.classList.toggle('hidden');
            const icon = btn.querySelector('i');
            if (icon) {
                icon.classList.toggle('fa-bars', menu.classList.contains('hidden'));
                icon.classList.toggle('fa-xmark', !menu.classList.contains('hidden'));
            }
        });

        const mobileLinks = menu.querySelectorAll('a');
        mobileLinks.forEach(link => {
            link.addEventListener('click', () => {
                menu.classList.add('hidden');
                const icon = btn.querySelector('i');
                if (icon) {
                    icon.classList.remove('fa-xmark');
                    icon.classList.add('fa-bars');
                }
            });
        });
    }

    // --- Shipment Tracking (live lookup via /api/track) ---
    const trackingForm = document.getElementById('tracking-form');
    const trackingInput = document.getElementById('tracking-input');
    const trackingResult = document.getElementById('tracking-result');

    if (trackingForm && trackingInput && trackingResult) {
        const baseClass = 'mt-4 p-4 rounded-xl text-sm border ';

        const showMessage = (message, type) => {
            const styles = {
                error: 'bg-red-100 text-red-800 border-red-200',
                loading: 'bg-gray-100 text-gray-600 border-gray-200 animate-pulse',
            };
            trackingResult.className = baseClass + 'text-center font-semibold ' + styles[type];
            trackingResult.replaceChildren();
            const icon = document.createElement('i');
            icon.className = type === 'loading'
                ? 'fa-solid fa-circle-notch fa-spin mr-2'
                : 'fa-solid fa-circle-exclamation mr-2';
            trackingResult.append(icon, document.createTextNode(message));
        };

        const formatDate = (iso) =>
            new Date(iso).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' });

        // Built with textContent only - never inject server/user text as HTML.
        const showShipment = (data) => {
            trackingResult.className = baseClass + 'text-left bg-green-50 text-gray-800 border-green-200';
            trackingResult.replaceChildren();

            const head = document.createElement('p');
            head.className = 'font-bold text-green-800';
            const icon = document.createElement('i');
            icon.className = 'fa-solid fa-circle-check mr-2';
            head.append(icon, document.createTextNode(data.status));

            const meta = document.createElement('p');
            meta.className = 'text-xs text-gray-600 mt-1';
            meta.textContent = `${data.ref} · ${data.service} to ${data.destination} · updated ${formatDate(data.updatedAt)}`;

            const list = document.createElement('ol');
            list.className = 'mt-3 space-y-2';
            data.events.forEach((ev) => {
                const li = document.createElement('li');
                li.className = 'border-l-2 border-sams-gold pl-3';
                const title = document.createElement('p');
                title.className = 'font-semibold';
                title.textContent = ev.location ? `${ev.status} - ${ev.location}` : ev.status;
                li.append(title);
                if (ev.note) {
                    const note = document.createElement('p');
                    note.className = 'text-gray-600';
                    note.textContent = ev.note;
                    li.append(note);
                }
                const when = document.createElement('p');
                when.className = 'text-xs text-gray-400';
                when.textContent = formatDate(ev.created_at);
                li.append(when);
                list.append(li);
            });

            trackingResult.append(head, meta, list);
        };

        trackingForm.addEventListener('submit', async (e) => {
            e.preventDefault();

            const ref = trackingInput.value.trim().toUpperCase();
            if (ref.length < 5) {
                showMessage('Please enter a valid tracking number.', 'error');
                return;
            }

            showMessage('Searching...', 'loading');

            try {
                const res = await fetch('/api/track?ref=' + encodeURIComponent(ref));
                const data = await res.json().catch(() => ({}));
                if (!res.ok) {
                    showMessage(data.error || 'Tracking is temporarily unavailable. Please try again shortly.', 'error');
                    return;
                }
                showShipment(data);
            } catch (error) {
                showMessage('Network error. Please check your connection and try again.', 'error');
            }
        });
    }

    // Links in our emails open the site with ?track=SL-XX-XXXXXX: fill the box and look it up.
    if (trackingForm && trackingInput) {
        const wanted = new URLSearchParams(window.location.search).get('track');
        if (wanted && /^[A-Za-z0-9-]{5,30}$/.test(wanted.trim())) {
            trackingInput.value = wanted.trim().toUpperCase();
            if (typeof trackingForm.requestSubmit === 'function') trackingForm.requestSubmit();
            else trackingForm.dispatchEvent(new Event('submit', { cancelable: true }));
        }
    }

    // --- Booking Request Form (POST /api/booking) ---
    const bookingForm = document.getElementById('booking-form');
    const bookingStatus = document.getElementById('booking-status');
    const bookingSubmit = document.getElementById('booking-submit');

    if (bookingForm && bookingStatus && bookingSubmit) {
        const dateInput = document.getElementById('booking-date');
        if (dateInput) {
            const now = new Date();
            const pad = (n) => String(n).padStart(2, '0');
            dateInput.min = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
        }

        const setBookingStatus = (message, type) => {
            const colours = { error: 'text-red-600', success: 'text-green-700', info: 'text-gray-600' };
            bookingStatus.className = 'mt-3 text-center text-sm font-semibold ' + colours[type];
            bookingStatus.textContent = message;
        };

        // --- Boxes & barrels with live price estimate (prices live in pricing.js, shared with the server) ---
        const itemsSet = document.getElementById('booking-items');
        const itemsList = document.getElementById('booking-items-list');
        const itemsTotal = document.getElementById('booking-items-total');
        const itemsQuote = document.getElementById('booking-items-quote');
        const serviceSel = document.getElementById('booking-service');
        const destSel = document.getElementById('booking-destination');
        const qtys = {}; // item id -> quantity
        let pricing = null;
        const pounds = (n) => '£' + n.toLocaleString('en-GB');

        const currentItems = () => Object.keys(qtys).filter((id) => qtys[id] > 0).map((id) => ({ id, qty: qtys[id] }));

        const renderTotal = () => {
            if (!pricing || !itemsTotal) return;
            const est = pricing.estimate(destSel.value, currentItems());
            if (!est.ok || !est.lines.length) { itemsTotal.classList.add('hidden'); itemsTotal.textContent = ''; return; }
            itemsTotal.classList.remove('hidden');
            itemsTotal.innerHTML = '';
            const strong = document.createElement('strong');
            strong.textContent = 'Estimated total: ' + pounds(est.total);
            itemsTotal.append(strong, ` (boxes ${pounds(est.boxTotal)} + shipping to ${destSel.value} ${pounds(est.shippingTotal)})`);
        };

        const buildItems = () => {
            itemsList.innerHTML = '';
            pricing.PRICE_ITEMS.forEach((p) => {
                const ship = pricing.SHIPPING[destSel.value]?.[p.id];
                if (ship == null) return;
                qtys[p.id] = qtys[p.id] || 0;
                const row = document.createElement('div');
                row.className = 'flex items-center justify-between gap-3 py-3';
                const info = document.createElement('div');
                info.className = 'min-w-0';
                const nm = document.createElement('div');
                nm.className = 'font-bold text-sams-blue';
                nm.textContent = p.name;
                const meta = document.createElement('div');
                meta.className = 'text-xs text-gray-500';
                meta.textContent = `${p.size} · box ${pounds(p.box)} + shipping ${pounds(ship)}`;
                info.append(nm, meta);

                const ctl = document.createElement('div');
                ctl.className = 'flex shrink-0 items-center gap-1';
                const mk = (label, aria) => {
                    const b = document.createElement('button');
                    b.type = 'button';
                    b.textContent = label;
                    b.setAttribute('aria-label', `${aria} ${p.name}`);
                    b.className = 'flex h-11 w-11 items-center justify-center rounded-xl border-2 border-gray-200 bg-white text-lg font-bold text-sams-blue hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-sams-blue/30';
                    return b;
                };
                const minus = mk('−', 'Fewer');
                const plus = mk('+', 'More');
                const out = document.createElement('span');
                out.className = 'w-8 text-center font-bold tabular-nums';
                out.setAttribute('data-qty', p.id);
                out.textContent = String(qtys[p.id]);
                const set = (n) => {
                    qtys[p.id] = Math.max(0, Math.min(pricing.MAX_QTY_PER_ITEM, n));
                    out.textContent = String(qtys[p.id]);
                    renderTotal();
                };
                minus.addEventListener('click', () => set(qtys[p.id] - 1));
                plus.addEventListener('click', () => set(qtys[p.id] + 1));
                ctl.append(minus, out, plus);
                row.append(info, ctl);
                itemsList.append(row);
            });
        };

        let lastDest = '';
        const refreshItems = async () => {
            if (!itemsSet) return;
            const service = serviceSel.value;
            const dest = destSel.value;
            const abroad = (dest === 'Ghana' || dest === 'Jamaica') && ['sea_freight', 'doorstep', 'store_pickup'].includes(service);
            itemsSet.classList.add('hidden');
            itemsQuote.classList.add('hidden');
            if (!abroad) return;
            try {
                pricing = pricing || await import('./pricing.js');
            } catch (err) { return; } // no estimate if the file can't load; the form still works
            if (pricing.priceable(service, dest)) {
                if (dest !== lastDest) { Object.keys(qtys).forEach((k) => delete qtys[k]); lastDest = dest; }
                buildItems();
                renderTotal();
                itemsSet.classList.remove('hidden');
            } else {
                itemsQuote.classList.remove('hidden');
            }
        };
        serviceSel.addEventListener('change', refreshItems);
        destSel.addEventListener('change', refreshItems);

        // "Clear form" button: the browser empties the fields, we also clear the message under the form.
        bookingForm.addEventListener('reset', () => {
            bookingStatus.className = 'mt-3 hidden text-center text-sm font-semibold';
            bookingStatus.textContent = '';
            Object.keys(qtys).forEach((k) => delete qtys[k]);
            lastDest = '';
            if (itemsSet) { itemsSet.classList.add('hidden'); itemsQuote.classList.add('hidden'); itemsList.innerHTML = ''; }
            if (itemsTotal) { itemsTotal.classList.add('hidden'); itemsTotal.textContent = ''; }
        });

        bookingForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            if (!bookingForm.reportValidity()) return;

            const bookingPhone = phoneOf('booking-phone');
            if (!bookingPhone) { setBookingStatus(PHONE_HELP, 'error'); return; }

            const value = (id) => document.getElementById(id).value;
            const payload = {
                service: value('booking-service'),
                destination: value('booking-destination'),
                name: value('booking-name'),
                phone: bookingPhone,
                email: value('booking-email'),
                pickupAddress: value('booking-pickup'),
                deliveryAddress: value('booking-delivery'),
                preferredDate: value('booking-date'),
                description: value('booking-description'),
                website: value('booking-website'),
                consent: document.getElementById('booking-consent').checked,
            };
            if (itemsSet && !itemsSet.classList.contains('hidden')) payload.items = currentItems();

            bookingSubmit.disabled = true;
            setBookingStatus('Sending your request...', 'info');

            try {
                const res = await fetch('/api/booking', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(payload),
                });
                const data = await res.json().catch(() => ({}));
                if (!res.ok) {
                    setBookingStatus(data.error || 'Something went wrong. Please try again or call us.', 'error');
                    return;
                }
                bookingForm.reset();
                const est = data.total ? ` Your estimated total is £${data.total} (boxes £${data.boxTotal} + shipping £${data.shippingTotal}); we will confirm the final price.` : '';
                setBookingStatus(`Thank you! Your request reference is ${data.reference}.${est} We will contact you shortly to confirm.`, 'success');
            } catch (error) {
                setBookingStatus('Network error. Please check your connection and try again.', 'error');
            } finally {
                bookingSubmit.disabled = false;
            }
        });
    }
    // --- Supplies shop (GET /api/supplies for the catalogue, POST /api/supplies to order) ---
    const supplyForm = document.getElementById('supply-form');

    if (supplyForm) {
        const itemsBox = document.getElementById('supply-items');
        const details = document.getElementById('supply-details');
        const totalBox = document.getElementById('supply-total');
        const supplyStatus = document.getElementById('supply-status');
        const supplySubmit = document.getElementById('supply-submit');
        const addressWrap = document.getElementById('supply-address-wrap');
        const addressInput = document.getElementById('supply-address');
        let catalogue = [];

        const gbp = (pence) => '\u00A3' + (pence / 100).toFixed(2);

        const make = (tag, className, text) => {
            const node = document.createElement(tag);
            if (className) node.className = className;
            if (text !== undefined) node.textContent = text;
            return node;
        };

        const setSupplyStatus = (message, type) => {
            const colours = { error: 'text-red-600', success: 'text-green-700', info: 'text-gray-600' };
            supplyStatus.className = 'text-center text-sm font-semibold ' + colours[type];
            supplyStatus.textContent = message;
        };

        const quantityOf = (item) => {
            const input = document.getElementById('supply-qty-' + item.id);
            return input ? Math.floor(Number(input.value) || 0) : 0;
        };
        const chosen = () => catalogue.map((item) => ({ item, qty: quantityOf(item) })).filter((pick) => pick.qty > 0);

        const updateTotal = () => {
            const picks = chosen();
            if (!picks.length) {
                totalBox.classList.add('hidden');
                return;
            }
            const count = picks.reduce((n, pick) => n + pick.qty, 0);
            const allPriced = picks.every((pick) => pick.item.pricePence !== null);
            totalBox.textContent = allPriced
                ? `${count} item${count === 1 ? '' : 's'} selected. Estimated total: ${gbp(picks.reduce((sum, pick) => sum + pick.item.pricePence * pick.qty, 0))}. We confirm the final total before you pay.`
                : `${count} item${count === 1 ? '' : 's'} selected. We will confirm the total price when we contact you.`;
            totalBox.classList.remove('hidden');
        };

        const renderCatalogue = () => {
            itemsBox.replaceChildren();
            if (!catalogue.length) {
                itemsBox.append(make('p', 'text-center text-gray-600 text-sm', 'Our online catalogue is being updated. Please call us to order supplies.'));
                return;
            }
            const groups = new Map();
            for (const item of catalogue) {
                if (!groups.has(item.category)) groups.set(item.category, []);
                groups.get(item.category).push(item);
            }
            for (const [category, list] of groups) {
                const group = make('div', 'mb-6 last:mb-0');
                group.append(make('h3', 'font-heading font-bold text-sams-blue text-lg mb-2', category));
                const box = make('div', 'divide-y divide-gray-200 rounded-2xl border border-gray-200 bg-gray-50');
                for (const item of list) {
                    const row = make('div', 'flex items-center justify-between gap-4 px-4 py-3');
                    const text = make('div', 'min-w-0');
                    text.append(make('p', 'font-semibold text-gray-900', item.name));
                    if (item.description) text.append(make('p', 'text-xs text-gray-500', item.description));
                    text.append(make('p', 'text-sm font-semibold text-sams-light-blue mt-0.5',
                        item.pricePence === null ? 'Price on request' : `${gbp(item.pricePence)} per ${item.unit}`));

                    const label = make('label', 'shrink-0');
                    label.append(make('span', 'sr-only', 'Quantity of ' + item.name));
                    const input = make('input', 'w-20 min-h-[44px] rounded-xl border-2 border-gray-200 bg-white px-3 text-center text-gray-900 focus:border-sams-blue focus:outline-none focus:ring-2 focus:ring-sams-blue/20');
                    input.type = 'number';
                    input.id = 'supply-qty-' + item.id;
                    input.min = '0';
                    input.max = '500';
                    input.step = '1';
                    input.inputMode = 'numeric';
                    input.setAttribute('value', '0'); // so form.reset() returns to 0
                    input.value = '0';
                    input.addEventListener('input', updateTotal);
                    label.append(input);

                    row.append(text, label);
                    box.append(row);
                }
                group.append(box);
                itemsBox.append(group);
            }
        };

        const loadCatalogue = async () => {
            try {
                const res = await fetch('/api/supplies');
                const data = await res.json().catch(() => ({}));
                if (!res.ok) throw new Error(data.error || 'Request failed');
                catalogue = Array.isArray(data.items) ? data.items : [];
                renderCatalogue();
                details.classList.toggle('hidden', catalogue.length === 0);
            } catch (error) {
                itemsBox.replaceChildren(make('p', 'text-center text-gray-600 text-sm', 'Products are temporarily unavailable. Please call us to order supplies.'));
            }
        };

        // Only fetch the catalogue when the visitor gets near the section.
        if ('IntersectionObserver' in window) {
            const observer = new IntersectionObserver((entries) => {
                if (entries.some((entry) => entry.isIntersecting)) {
                    observer.disconnect();
                    loadCatalogue();
                }
            }, { rootMargin: '400px' });
            observer.observe(supplyForm);
        } else {
            loadCatalogue();
        }

        const fulfilment = () => {
            const checked = supplyForm.querySelector('input[name="supply-fulfilment"]:checked');
            return checked ? checked.value : 'delivery';
        };
        const syncAddress = () => {
            const delivery = fulfilment() === 'delivery';
            addressWrap.classList.toggle('hidden', !delivery);
            addressInput.required = delivery;
        };
        supplyForm.querySelectorAll('input[name="supply-fulfilment"]').forEach((radio) => radio.addEventListener('change', syncAddress));

        // "Clear form" button: empty the message now, and once the browser has put the fields back,
        // bring the total and the delivery-address box in line with them.
        supplyForm.addEventListener('reset', () => {
            supplyStatus.className = 'hidden text-center text-sm font-semibold';
            supplyStatus.textContent = '';
            setTimeout(() => { syncAddress(); updateTotal(); }, 0);
        });

        supplyForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const picks = chosen();
            if (!picks.length) {
                setSupplyStatus('Please choose at least one item.', 'error');
                return;
            }
            if (!supplyForm.reportValidity()) return;

            const supplyPhone = phoneOf('supply-phone');
            if (!supplyPhone) { setSupplyStatus(PHONE_HELP, 'error'); return; }

            const value = (id) => document.getElementById(id).value;
            const payload = {
                name: value('supply-name'),
                phone: supplyPhone,
                email: value('supply-email'),
                fulfilment: fulfilment(),
                address: value('supply-address'),
                note: value('supply-note'),
                items: picks.map((pick) => ({ id: pick.item.id, quantity: pick.qty })),
                website: value('supply-website'),
                consent: document.getElementById('supply-consent').checked,
            };

            supplySubmit.disabled = true;
            setSupplyStatus('Sending your order...', 'info');

            try {
                const res = await fetch('/api/supplies', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(payload),
                });
                const data = await res.json().catch(() => ({}));
                if (!res.ok) {
                    setSupplyStatus(data.error || 'Something went wrong. Please try again or call us.', 'error');
                    return;
                }
                supplyForm.reset();
                syncAddress();
                updateTotal();
                setSupplyStatus(`Thank you! Your order reference is ${data.reference}. We will contact you shortly to confirm your order and the total.`, 'success');
            } catch (error) {
                setSupplyStatus('Network error. Please check your connection and try again.', 'error');
            } finally {
                supplySubmit.disabled = false;
            }
        });
    }
});
