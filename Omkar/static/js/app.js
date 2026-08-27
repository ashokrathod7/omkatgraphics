/* OMKAR GRAPHICS — Firebase-compatible facade backed only by Flask + SQLite. */
(function () {
  'use strict';

  const listeners = new Map();

  function jsonRequest(url, options) {
    return fetch(url, Object.assign({
      credentials: 'same-origin',
      headers: { 'Accept': 'application/json', 'Content-Type': 'application/json' }
    }, options || {})).then(async (res) => {
      const text = await res.text();
      let data = {};
      try { data = text ? JSON.parse(text) : {}; } catch (_) {
        throw new Error('Server returned a non-JSON response (' + res.status + ').');
      }
      if (!res.ok) {
        const err = new Error(data.error || ('Request failed (' + res.status + ').'));
        err.status = res.status;
        throw err;
      }
      return data;
    });
  }

  function snapshot(value) {
    return {
      val: () => value,
      exists: () => value !== null && value !== undefined,
      key: null
    };
  }

  function notify(path, value) {
    const set = listeners.get(path);
    if (set) set.forEach(fn => { try { fn(snapshot(value)); } catch (e) { console.error(e); } });
  }

  function pathUrl(path) {
    return '/api/data/' + path.split('/').map(encodeURIComponent).join('/');
  }

  function Ref(path) { this.path = path.replace(/^\/+|\/+$/g, ''); }
  Ref.prototype.once = function () {
    return jsonRequest(pathUrl(this.path)).then(d => snapshot(d.value));
  };
  Ref.prototype.on = function (event, callback) {
    if (event !== 'value') return;
    if (!listeners.has(this.path)) listeners.set(this.path, new Set());
    listeners.get(this.path).add(callback);
    this.once().then(callback).catch(e => console.warn('Data load:', e.message));
    return callback;
  };
  Ref.prototype.off = function (event, callback) {
    const set = listeners.get(this.path);
    if (!set) return;
    if (callback) set.delete(callback); else set.clear();
  };
  Ref.prototype.set = function (value) {
    return jsonRequest(pathUrl(this.path), { method: 'PUT', body: JSON.stringify(value) }).then(d => {
      notify(this.path, d.value);
      return d;
    });
  };
  Ref.prototype.update = function (patch) {
    return jsonRequest(pathUrl(this.path), { method: 'PATCH', body: JSON.stringify(patch) }).then(d => {
      notify(this.path, d.value);
      return d;
    });
  };
  Ref.prototype.remove = function () {
    return jsonRequest(pathUrl(this.path), { method: 'DELETE' }).then(d => {
      notify(this.path, null);
      return d;
    });
  };
  Ref.prototype.push = function (value) {
    return jsonRequest(pathUrl(this.path) + '/push', { method: 'POST', body: JSON.stringify(value) }).then(d => {
      return { key: d.key, value: () => value };
    });
  };

  window.db = { ref: path => new Ref(path) };

  const authListeners = new Set();
  let currentUser = null;

  function userFromResponse(data) { return data && data.user ? data.user : null; }
  function notifyAuth(user) {
    currentUser = user || null;
    window.auth.currentUser = currentUser;
    authListeners.forEach(fn => { try { fn(currentUser); } catch (e) { console.error(e); } });
  }
  function refreshAuth() {
    return jsonRequest('/api/auth/me').then(data => {
      const next = userFromResponse(data);
      const old = currentUser && currentUser.uid;
      const neu = next && next.uid;
      if (old !== neu || JSON.stringify(currentUser) !== JSON.stringify(next)) notifyAuth(next);
      return next;
    }).catch(() => currentUser);
  }

  window.auth = {
    currentUser: null,
    onAuthStateChanged: function (fn) {
      authListeners.add(fn);
      refreshAuth().then(u => { try { fn(u); } catch (e) { console.error(e); } });
      return () => authListeners.delete(fn);
    },
    signInWithEmailAndPassword: function (email, password) {
      return jsonRequest('/api/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) }).then(d => {
        notifyAuth(d.user); return { user: d.user };
      });
    },
    createUserWithEmailAndPassword: function (email, password) {
      return jsonRequest('/api/auth/signup', { method: 'POST', body: JSON.stringify({ email, password }) }).then(d => {
        notifyAuth(d.user); return { user: d.user };
      });
    },
    signOut: function () {
      return jsonRequest('/api/auth/logout', { method: 'POST', body: '{}' }).then(() => { notifyAuth(null); });
    }
  };

  // Refresh login state and data subscriptions periodically so another admin/device sees saved changes.
  setInterval(refreshAuth, 5000);
  setInterval(() => {
    listeners.forEach((set, path) => {
      if (!set.size) return;
      jsonRequest(pathUrl(path)).then(d => notify(path, d.value)).catch(() => {});
    });
  }, 5000);
})();

/* OMKAR GRAPHICS — separated-build safety bootstrap */
(function(){
  function hideLoader(){
    var el=document.getElementById('loader');
    if(el) el.classList.add('hidden');
  }
  if(document.readyState !== 'loading') hideLoader();
  else document.addEventListener('DOMContentLoaded', hideLoader, {once:true});
  window.addEventListener('load', hideLoader, {once:true});
  setTimeout(hideLoader, 3000);
})();

const revealObserver = new IntersectionObserver((entries) => {
  entries.forEach(entry => {
    if (entry.isIntersecting) {
      entry.target.classList.add('active');
      revealObserver.unobserve(entry.target);
    }
  });
}, { threshold: 0.1 });
document.querySelectorAll('.reveal').forEach(el => revealObserver.observe(el));

const pages = document.querySelectorAll('.page');
const hamburger = document.getElementById('hamburger');
const mobileMenu = document.getElementById('mobileMenu');
const mobileOverlay = document.getElementById('mobileOverlay');

function navigateTo(pageId) {
  pages.forEach(p => p.classList.remove('active'));
  document.getElementById(pageId).classList.add('active');
  window.scrollTo({ top:0, behavior:'smooth' });
  document.querySelectorAll('.nav-links a, .mobile-menu a').forEach(link => { 
    link.classList.remove('active'); 
    if(link.getAttribute('data-page') === pageId) link.classList.add('active'); 
  });
  hamburger.classList.remove('active'); 
  mobileMenu.classList.remove('open'); 
  mobileOverlay.classList.remove('show');
  
  setTimeout(() => {
    document.querySelectorAll('#' + pageId + ' .reveal').forEach(el => {
      el.classList.add('active');
    });
  }, 100);
}
document.querySelectorAll('[data-page]').forEach(link => { link.addEventListener('click', (e) => { e.preventDefault(); navigateTo(link.getAttribute('data-page')); }); });

const navbar = document.getElementById('navbar');
const scrollTopBtn = document.getElementById('scrollTop');
const scrollProgress = document.getElementById('scrollProgress');
window.addEventListener('scroll', () => {
  const sh = document.documentElement.scrollHeight - window.innerHeight;
  scrollProgress.style.width = (window.scrollY / sh * 100) + '%';
  if (window.scrollY > 50) navbar.classList.add('scrolled'); else navbar.classList.remove('scrolled');
  if (window.scrollY > 400) scrollTopBtn.classList.add('show'); else scrollTopBtn.classList.remove('show');
});
scrollTopBtn.addEventListener('click', () => window.scrollTo({ top:0, behavior:'smooth' }));

const themeToggle = document.getElementById('themeToggle');
const themeIcon = document.getElementById('themeIcon');
function setTheme(isLight) {
  document.body.classList.toggle('light-mode', !!isLight);
  themeIcon.innerHTML = isLight
    ? '<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/>'
    : '<circle cx="12" cy="12" r="5"/><path d="M12 1v2M12 21v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M1 12h2M21 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42"/>';
  try { localStorage.setItem('omkar_theme', isLight ? 'light' : 'dark'); } catch(e) {}
}
try { setTheme(localStorage.getItem('omkar_theme') === 'light'); } catch(e) { setTheme(false); }
themeToggle.addEventListener('click', () => {
  setTheme(!document.body.classList.contains('light-mode'));
});

hamburger.addEventListener('click', () => { hamburger.classList.toggle('active'); mobileMenu.classList.toggle('open'); mobileOverlay.classList.toggle('show'); });
mobileOverlay.addEventListener('click', () => { hamburger.classList.remove('active'); mobileMenu.classList.remove('open'); mobileOverlay.classList.remove('show'); });

const skillObserver = new IntersectionObserver((entries) => { entries.forEach(e => { if (e.isIntersecting) { e.target.style.width = e.target.getAttribute('data-width'); skillObserver.unobserve(e.target); } }); }, { threshold:0.5 });
document.querySelectorAll('.skill-bar-fill').forEach(el => skillObserver.observe(el));

const statObserver = new IntersectionObserver((entries) => { entries.forEach(e => { if (e.isIntersecting) { const t = parseInt(e.target.getAttribute('data-target')); let c = 0; const inc = t / 50; const timer = setInterval(() => { c += inc; if (c >= t) { c = t; clearInterval(timer); } e.target.textContent = Math.floor(c) + (t === 100 ? '%' : '+'); }, 25); statObserver.unobserve(e.target); } }); }, { threshold:0.5 });
document.querySelectorAll('.stat-number').forEach(el => statObserver.observe(el));


const reviewsTrack = document.getElementById('reviewsTrack');
let reviewMarqueeTimer = null;

function setupReviewMarquee() {
  const track = document.getElementById('reviewsTrack');
  if (!track) return;

  // Remove any previous duplicate set.
  track.querySelectorAll('.review-marquee-clone').forEach(el => el.remove());

  const originals = Array.from(track.children).filter(el => !el.classList.contains('review-marquee-clone'));
  if (!originals.length) return;

  // Clone the complete set so the CSS animation loops seamlessly.
  originals.forEach(card => {
    const clone = card.cloneNode(true);
    clone.classList.add('review-marquee-clone');
    clone.setAttribute('aria-hidden', 'true');
    track.appendChild(clone);
  });

  // Restart animation cleanly after SQLite/Flask dynamically replaces reviews.
  track.style.animation = 'none';
  void track.offsetWidth;
  track.style.animation = 'clientReviewsMarquee 24s linear infinite';
}

function renderClientReviewsMarquee(reviews) {
  const track = document.getElementById('reviewsTrack');
  if (!track) return;

  track.innerHTML = '';
  (reviews || []).forEach(r => {
    const stars = Math.max(1, Math.min(5, Number(r.rating) || 5));
    let starsHtml = '';
    for (let i = 0; i < stars; i++) starsHtml += '<span>★</span>';
    const initial = String(r.name || 'U').charAt(0).toUpperCase();

    track.innerHTML +=
      '<div class="review-card">' +
        '<div class="review-stars">' + starsHtml + '</div>' +
        '<p class="review-text">"' + String(r.text || '') + '"</p>' +
        '<div class="review-author">' +
          '<div class="review-avatar">' + initial + '</div>' +
          '<div class="review-info"><h5>' + String(r.name || 'Client') + '</h5><span>' + String(r.role || 'Client') + '</span></div>' +
        '</div>' +
      '</div>';
  });

  setupReviewMarquee();
}

window.addEventListener('resize', setupReviewMarquee);
setupReviewMarquee();

document.getElementById('contactForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const name = document.getElementById('name').value.trim(); const phone = document.getElementById('phone').value.trim();
  const email = document.getElementById('email').value.trim(); const service = document.getElementById('service').value;
  const message = document.getElementById('message').value.trim(); let err = false;
  ['nameError','phoneError','messageError'].forEach(id => document.getElementById(id).classList.remove('show'));
  if (!name) { document.getElementById('nameError').classList.add('show'); err = true; }
  if (!phone) { document.getElementById('phoneError').classList.add('show'); err = true; }
  if (!message) { document.getElementById('messageError').classList.add('show'); err = true; }
  if (err) return;
  fetch('/api/messages',{method:'POST',headers:{'Accept':'application/json','Content-Type':'application/json'},credentials:'same-origin',body:JSON.stringify({name,phone,email,service,message})}).then(async r=>{const d=await r.json().catch(()=>({}));if(!r.ok)throw new Error(d.error||'Could not send message.');}).then(() => { 
    document.getElementById('formSuccess').classList.add('show'); 
    document.getElementById('contactForm').reset(); 
    setTimeout(() => document.getElementById('formSuccess').classList.remove('show'), 5000); 
  });
});

function hexToRgb(hex) { const r = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex); return r ? [parseInt(r[1],16), parseInt(r[2],16), parseInt(r[3],16)] : null; }
function rgbToHex(r,g,b) { return "#" + (1<<24|r<<16|g<<8|b).toString(16).slice(1); }
function shade(hex, pct) { const rgb = hexToRgb(hex); if (!rgb) return hex; return rgbToHex(Math.min(255,Math.round(rgb[0]*(1+pct))), Math.min(255,Math.round(rgb[1]*(1+pct))), Math.min(255,Math.round(rgb[2]*(1+pct)))); }
function applyColor(p, a) { const r = document.documentElement; r.style.setProperty('--blue', p); r.style.setProperty('--blue-2', shade(p, 0.15)); r.style.setProperty('--purple', a); r.style.setProperty('--violet', shade(a, 0.15)); r.style.setProperty('--grad', 'linear-gradient(135deg, ' + p + ' 0%, ' + shade(p,0.15) + ' 40%, ' + a + ' 70%, ' + shade(a,0.15) + ' 100%)'); }

function renderHeaderColors() {
  const containers = [document.getElementById('headerColors'), document.getElementById('mobileColors')];
  containers.forEach(container => {
    if (!container) return;
    container.innerHTML = '';
    currentColors.forEach((c, i) => {
      if (!c.hidden) {
        const div = document.createElement('div');
        div.className = 'header-color' + (i === activeColorIdx ? ' active' : '');
        div.setAttribute('data-idx', i);
        div.style.background = 'linear-gradient(135deg, ' + c.primary + ', ' + c.accent + ')';
        div.addEventListener('click', () => {
          activeColorIdx = i;
          applyColor(c.primary, c.accent);
          db.ref('website/colorSettings').update({ activeIndex: i }).catch(e => console.warn('Color setting save:', e.message));
          document.querySelectorAll('.header-color').forEach(el => el.classList.remove('active'));
          document.querySelectorAll('.header-color[data-idx="' + i + '"]').forEach(el => el.classList.add('active'));
        });
        container.appendChild(div);
      }
    });
  });
}

db.ref('website/colors').on('value', s => {
  const d = s.val();
  if (d && Array.isArray(d) && d.length > 0) {
    currentColors = d.map(c => {
      if (!c) return null;
      c.hidden = c.hidden || false;
      return c;
    }).filter(Boolean);
  } else {
    currentColors = defaultColors;
  }
  renderHeaderColors();
  renderAdminColors();
});

db.ref('website/colorSettings').on('value', s => {
  const settings = s.val() || {};
  if (settings.activeIndex !== undefined && currentColors[settings.activeIndex]) {
    activeColorIdx = settings.activeIndex;
    applyColor(currentColors[activeColorIdx].primary, currentColors[activeColorIdx].accent);
    document.querySelectorAll('#mobileColors .header-color').forEach(c => c.classList.remove('active'));
    document.querySelectorAll('#mobileColors .header-color[data-idx="' + activeColorIdx + '"]').forEach(c => c.classList.add('active'));
  }
});

db.ref('website/sectionVisibility').on('value', snap => {
  const vis = snap.val() || {};
  document.getElementById('heroServicesBar').style.display = vis.herobar === false ? 'none' : 'grid';
  document.getElementById('statsSection').style.display = vis.stats === false ? 'none' : 'block';
  document.getElementById('reviews').style.display = vis.reviews === false ? 'none' : 'block';
  document.getElementById('ctaSection').style.display = vis.cta === false ? 'none' : 'block';
  document.getElementById('aboutSkills').style.display = vis.skills === false ? 'none' : 'block';
  
  if (document.getElementById('vis_herobar')) document.getElementById('vis_herobar').checked = vis.herobar !== false;
  if (document.getElementById('vis_stats')) document.getElementById('vis_stats').checked = vis.stats !== false;
  if (document.getElementById('vis_reviews')) document.getElementById('vis_reviews').checked = vis.reviews !== false;
  if (document.getElementById('vis_cta')) document.getElementById('vis_cta').checked = vis.cta !== false;
  if (document.getElementById('vis_skills')) document.getElementById('vis_skills').checked = vis.skills !== false;
});

const navAuthBtn = document.getElementById('navAuthBtn');
const mobileAuthBtn = document.getElementById('mobileAuthBtn');
const mobileLoginBtn = document.getElementById('mobileLoginBtn');
const mobileSignupBtn = document.getElementById('mobileSignupBtn');
const mobileAuthActions = document.getElementById('mobileAuthActions');
const authModal = document.getElementById('authModal');
const authTitle = document.getElementById('authTitle');
const authSub = document.getElementById('authSub');
const authSubmit = document.getElementById('authSubmit');
const authError = document.getElementById('authError');
const authToggle = document.getElementById('authToggle');
const authEmail = document.getElementById('authEmail');
const authPass = document.getElementById('authPass');
let isLoginMode = true;

function showAuthError(message) {
  authError.textContent = message;
  authError.classList.add('show');
}
function resetAuthButton() {
  authSubmit.disabled = false;
  authSubmit.textContent = isLoginMode ? 'LOGIN' : 'SIGN UP';
}
function openAuthModal(mode = 'login') {
  isLoginMode = mode !== 'signup';
  authTitle.textContent = isLoginMode ? 'LOGIN' : 'SIGN UP';
  authSub.textContent = isLoginMode ? 'Welcome back! Please enter your details.' : 'Create your account.';
  authSubmit.textContent = isLoginMode ? 'LOGIN' : 'SIGN UP';
  authToggle.innerHTML = isLoginMode ? 'Don\'t have an account? <span id="authToggleText">Sign Up</span>' : 'Already have an account? <span id="authToggleText">Login</span>';
  authError.classList.remove('show');
  authModal.classList.add('open');
  setTimeout(() => authEmail.focus(), 100);
}
function closeAuthModal() {
  authModal.classList.remove('open');
  resetAuthButton();
}

navAuthBtn.addEventListener('click', () => {
  if (auth.currentUser) {
    if (confirm('Logout?')) auth.signOut();
  } else openAuthModal('login');
});
if (mobileAuthBtn) mobileAuthBtn.addEventListener('click', () => {
  if (auth.currentUser && confirm('Logout?')) auth.signOut();
});
function closeMobileMenu(){ hamburger.classList.remove('active'); mobileMenu.classList.remove('open'); mobileOverlay.classList.remove('show'); }
if (mobileLoginBtn) mobileLoginBtn.addEventListener('click', () => { closeMobileMenu(); openAuthModal('login'); });
if (mobileSignupBtn) mobileSignupBtn.addEventListener('click', () => { closeMobileMenu(); openAuthModal('signup'); });
document.getElementById('authClose').addEventListener('click', closeAuthModal);
authModal.addEventListener('click', e => { if (e.target === authModal) closeAuthModal(); });

authToggle.addEventListener('click', e => {
  if (e.target.closest('#authToggleText') || e.currentTarget === authToggle) {
    isLoginMode = !isLoginMode;
    authTitle.textContent = isLoginMode ? 'LOGIN' : 'SIGN UP';
    authSub.textContent = isLoginMode ? 'Welcome back! Please enter your details.' : 'Create your account.';
    authSubmit.textContent = isLoginMode ? 'LOGIN' : 'SIGN UP';
    authToggle.innerHTML = isLoginMode ? 'Don\'t have an account? <span id="authToggleText">Sign Up</span>' : 'Already have an account? <span id="authToggleText">Login</span>';
    authError.classList.remove('show');
  }
});
authPass.addEventListener('keydown', e => { if (e.key === 'Enter') authSubmit.click(); });
const authPassToggle=document.getElementById('authPassToggle');
if(authPassToggle){authPassToggle.addEventListener('click',()=>{authPass.type=authPass.type==='password'?'text':'password';});}


authSubmit.addEventListener('click', async () => {
  const email = authEmail.value.trim();
  const pass = authPass.value;
  authError.classList.remove('show');

  if (!email || !pass) return showAuthError('Enter email and password!');
  if (!/^\S+@\S+\.\S+$/.test(email)) return showAuthError('Please enter a valid email address.');
  if (pass.length < 6) return showAuthError('Password must be at least 6 characters.');

  authSubmit.disabled = true;
  authSubmit.textContent = 'PLEASE WAIT...';

  try {
    if (isLoginMode) {
      await auth.signInWithEmailAndPassword(email, pass);
      authEmail.value = '';
      authPass.value = '';
      closeAuthModal();
    } else {
      const userCred = await auth.createUserWithEmailAndPassword(email, pass);
      const uid = userCred.user.uid;
      try {
        await db.ref('users/' + uid).set({
          displayName: email.split('@')[0], email: email, photoURL: '', bio: '',
          createdAt: Date.now()
        });
      } catch (dbErr) {
        console.warn('Profile database save failed:', dbErr);
      }
      authEmail.value = '';
      authPass.value = '';
      closeAuthModal();
    }
  } catch (err) {
    console.error('Authentication error:', err);
    let msg = isLoginMode ? 'Login failed.' : 'Sign up failed.';
    switch (err.code) {
      case 'auth/user-not-found': msg = 'No account found. Please Sign Up first.'; break;
      case 'auth/wrong-password':
      case 'auth/invalid-credential': msg = 'Incorrect email or password.'; break;
      case 'auth/email-already-in-use': msg = 'This email is already registered. Please Login.'; break;
      case 'auth/weak-password': msg = 'Password is too weak. Use at least 6 characters.'; break;
      case 'auth/invalid-email': msg = 'Invalid email address.'; break;
      case 'auth/network-request-failed': msg = 'Network error. Check your internet connection.'; break;
      case 'api/invalid-response': msg = err.message; break;
      case 'auth/too-many-requests': msg = 'Too many attempts. Please wait and try again.'; break;
      default: if (err.message) msg = err.message;
    }
    showAuthError(msg);
    resetAuthButton();
  }
});

const navProfileBtn = document.getElementById('navProfileBtn');
const mobileProfileBtn = document.getElementById('mobileProfileBtn');
const profileModal = document.getElementById('profileModal');

auth.onAuthStateChanged(user => {
  document.body.classList.toggle('logged-in', !!user);
  if (user) {
    navAuthBtn.innerHTML = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg><span>LOGOUT</span>';
    if (mobileLoginBtn) mobileLoginBtn.style.display='none';
    if (mobileSignupBtn) mobileSignupBtn.style.display='none';
    if (mobileAuthActions) mobileAuthActions.innerHTML='<button class="nav-auth-btn mobile-logout-btn" id="mobileAuthBtn" type="button"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg><span>LOGOUT</span></button>';
    const mobileLogoutBtn=document.getElementById('mobileAuthBtn'); if(mobileLogoutBtn) mobileLogoutBtn.addEventListener('click',()=>{if(confirm('Logout?'))auth.signOut();});
    navProfileBtn.style.display = 'flex';
    mobileProfileBtn.style.display = 'flex';
    db.ref('users/' + user.uid).on('value', snap => {
      currentUserData = snap.val() || {};
      if (!snap.val()) {
        db.ref('users/' + user.uid).set({ displayName: user.email.split('@')[0], email: user.email, photoURL: '', bio: '', createdAt: Date.now() });
      }
    });
    if (user.isAdmin) {
      document.getElementById('adminLoginBtn').classList.add('show');
      document.body.classList.add('admin-mode');
    } else {
      document.getElementById('adminLoginBtn').classList.remove('show');
      document.body.classList.remove('admin-mode');
    }
  } else {
    navAuthBtn.innerHTML = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg><span>LOGIN</span>';
    if(mobileAuthActions){ mobileAuthActions.innerHTML='<button class="nav-auth-btn mobile-login-btn" id="mobileLoginBtn" type="button"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4"/><path d="M10 17l5-5-5-5"/><path d="M15 12H3"/></svg><span>LOGIN</span></button><button class="nav-auth-btn mobile-signup-btn" id="mobileSignupBtn" type="button"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M15 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="8" cy="7" r="4"/><path d="M19 8v6M16 11h6"/></svg><span>SIGN UP</span></button>'; const ml=document.getElementById('mobileLoginBtn'), ms=document.getElementById('mobileSignupBtn'); if(ml)ml.addEventListener('click',()=>{closeMobileMenu();openAuthModal('login');}); if(ms)ms.addEventListener('click',()=>{closeMobileMenu();openAuthModal('signup');}); }
    navProfileBtn.style.display = 'none';
    mobileProfileBtn.style.display = 'none';
    document.getElementById('adminLoginBtn').classList.remove('show');
    document.body.classList.remove('admin-mode');
    document.getElementById('adminDashboard').classList.remove('open');
    currentUserData = null;
  }
});

function openProfileModal() {
  if (!auth.currentUser) return;
  const user = auth.currentUser;
  document.getElementById('profileEmail').value = user.email || '';
  document.getElementById('profileName').value = currentUserData.displayName || user.email.split('@')[0];
  document.getElementById('profileBio').value = currentUserData.bio || '';
  const preview = document.getElementById('profilePhotoPreview');
  if (currentUserData.photoURL) {
    preview.innerHTML = '<img src="' + currentUserData.photoURL + '" alt="Profile">';
  } else {
    preview.innerHTML = '<span class="placeholder">' + (currentUserData.displayName || 'U').charAt(0).toUpperCase() + '</span>';
  }
  profileModal.classList.add('open');
}
navProfileBtn.addEventListener('click', openProfileModal);
mobileProfileBtn.addEventListener('click', () => { hamburger.classList.remove('active'); mobileMenu.classList.remove('open'); mobileOverlay.classList.remove('show'); openProfileModal(); });
document.getElementById('profileClose').addEventListener('click', () => profileModal.classList.remove('open'));
profileModal.addEventListener('click', e => { if (e.target === profileModal) profileModal.classList.remove('open'); });

document.getElementById('profilePhotoInput').addEventListener('change', (e) => {
  const file = e.target.files[0];
  if (!file) return;
  const user = auth.currentUser;
  if (!user) return;
  const preview = document.getElementById('profilePhotoPreview');
  preview.innerHTML = '<span class="placeholder">Processing...</span>';
  
  const reader = new FileReader();
  reader.onload = function(ev) {
    const base64String = ev.target.result;
    preview.innerHTML = '<img src="' + base64String + '" alt="Profile">';
    db.ref('users/' + user.uid).update({ photoURL: base64String });
  };
  reader.onerror = function(err) {
    alert('Error reading file.');
    preview.innerHTML = '<span class="placeholder">U</span>';
  };
  reader.readAsDataURL(file);
});

document.getElementById('profileSaveBtn').addEventListener('click', () => {
  const user = auth.currentUser;
  if (!user) return;
  const name = document.getElementById('profileName').value.trim();
  const bio = document.getElementById('profileBio').value.trim();
  db.ref('users/' + user.uid).update({ displayName: name, bio: bio }).then(() => {
    alert('Profile saved successfully!');
    profileModal.classList.remove('open');
  });
});

const adminLoginBtn = document.getElementById('adminLoginBtn');
const adminDashboard = document.getElementById('adminDashboard');
adminLoginBtn.addEventListener('click', () => {
  if (auth.currentUser && auth.currentUser.isAdmin) {
    adminDashboard.classList.add('open'); 
    loadAdminData();
  } else {
    alert('Admin only. Login with birajdaromkar725@gmail.com');
    openAuthModal();
  }
});
document.getElementById('adminCloseBtn').addEventListener('click', () => adminDashboard.classList.remove('open'));
document.getElementById('adminLogoutBtn').addEventListener('click', () => { adminDashboard.classList.remove('open'); auth.signOut(); });
async function loadAdminCredentials(){const e=document.getElementById('adminNewEmail');if(!e||!auth.currentUser?.isAdmin)return;try{const r=await fetch('/api/admin/credentials');const d=await r.json();if(r.ok)e.value=d.email||'';}catch(_){}}
const saveAdminCredentialsBtn=document.getElementById('saveAdminCredentialsBtn');
if(saveAdminCredentialsBtn){saveAdminCredentialsBtn.addEventListener('click',async()=>{const status=document.getElementById('adminCredentialsStatus');const currentPassword=document.getElementById('adminCurrentPassword')?.value||'';const email=document.getElementById('adminNewEmail')?.value.trim()||'';const password=document.getElementById('adminNewPassword')?.value||'';if(!currentPassword||!email||!password){if(status)status.textContent='Fill all admin login fields.';return;}saveAdminCredentialsBtn.disabled=true;saveAdminCredentialsBtn.textContent='SAVING...';try{const r=await fetch('/api/admin/credentials',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({currentPassword,email,password})});const d=await r.json();if(!r.ok)throw new Error(d.error||'Could not update admin login.');auth.currentUser=d.user;if(status)status.textContent='Admin email and password updated successfully.';document.getElementById('adminCurrentPassword').value='';document.getElementById('adminNewPassword').value='';}catch(e){if(status)status.textContent=e.message;}finally{saveAdminCredentialsBtn.disabled=false;saveAdminCredentialsBtn.textContent='SAVE ADMIN LOGIN';}});}
const adminNewPasswordToggle=document.getElementById('adminNewPasswordToggle');if(adminNewPasswordToggle)adminNewPasswordToggle.addEventListener('click',()=>{const i=document.getElementById('adminNewPassword');if(i)i.type=i.type==='password'?'text':'password';});
loadAdminCredentials();


/* ===== GLOBAL WEBSITE IMAGE MANAGER ===== */
const STATIC_IMAGE_DEFS = [
  {id:'top-mobile-logo', label:'Top / Mobile Logo', selector:'body > img[alt="OMKAR"]'},
  {id:'nav-logo', label:'Header Logo', selector:'.nav-logo .logo-img'},
  {id:'about-logo', label:'About Section Logo', selector:'[alt="OMKAR Logo"]'},
  {id:'footer-logo', label:'Footer Logo', selector:'.footer-brand .logo-img'}
];
let staticImageState = {};
function getStaticImageElement(def){ try{return document.querySelector(def.selector);}catch(e){return null;} }
function applyStaticImages(data){
  staticImageState=data||{};
  STATIC_IMAGE_DEFS.forEach(def=>{const el=getStaticImageElement(def);const saved=staticImageState[def.id];if(el&&saved&&saved.src){el.src=saved.src;el.style.display='';}});
}
function renderStaticImageManager(){
  const list=document.getElementById('adminStaticImagesList'); if(!list)return;
  list.innerHTML='';
  STATIC_IMAGE_DEFS.forEach(def=>{
    const el=getStaticImageElement(def), saved=staticImageState[def.id]||{}, original=el?(el.getAttribute('src')||''):'', current=saved.src||original;
    const card=document.createElement('div'); card.className='admin-static-image-card'; card.dataset.imageId=def.id;
    const title=document.createElement('h4'); title.textContent=def.label; card.appendChild(title);
    const grid=document.createElement('div'); grid.className='admin-static-image-grid';
    const preview=document.createElement('img'); preview.className='admin-static-image-preview'; preview.src=current; preview.alt=def.label; grid.appendChild(preview);
    const fields=document.createElement('div'); fields.className='admin-static-image-fields';
    const name=document.createElement('input'); name.type='text'; name.className='admin-static-name'; name.value=def.label; name.placeholder='Image name'; fields.appendChild(name);
    const url=document.createElement('input'); url.type='url'; url.className='admin-static-url'; url.value=current; url.placeholder='Paste image URL'; fields.appendChild(url);
    const file=document.createElement('input'); file.type='file'; file.className='admin-static-file'; file.accept='image/*'; fields.appendChild(file);
    const actions=document.createElement('div'); actions.className='admin-static-image-actions';
    const useUrl=document.createElement('button'); useUrl.type='button'; useUrl.textContent='Use URL';
    const remove=document.createElement('button'); remove.type='button'; remove.textContent='Remove Saved Change';
    const deleteLogo=document.createElement('button'); deleteLogo.type='button'; deleteLogo.className='admin-delete-logo-btn'; deleteLogo.textContent='DELETE LOGO';
    actions.append(useUrl,remove,deleteLogo); fields.appendChild(actions);
    const note=document.createElement('small'); note.style.color='var(--muted)'; note.textContent='DELETE LOGO removes only the saved SQLite/Flask image. The original fallback remains, so the website will not break.'; fields.appendChild(note);
    grid.appendChild(fields); card.appendChild(grid); list.appendChild(card);
    useUrl.addEventListener('click',()=>{const u=url.value.trim();if(!u){alert('Paste an image URL first.');return;}preview.src=u;card.dataset.pendingSrc=u;card.dataset.pendingRemove='false';});
    file.addEventListener('change',e=>{const f=e.target.files[0];if(!f)return;if(!f.type.startsWith('image/')){alert('Please select an image file.');file.value='';return;}if(f.size>12*1024*1024){alert('Image is too large. Keep it under 12 MB.');file.value='';return;}const r=new FileReader();r.onload=()=>{preview.src=r.result;url.value='';card.dataset.pendingSrc=r.result;card.dataset.pendingRemove='false';};r.readAsDataURL(f);});
    remove.addEventListener('click',()=>{card.dataset.pendingRemove='true';card.dataset.pendingSrc='';preview.src=original;url.value=original;});
    deleteLogo.addEventListener('click',()=>{
      if(!confirm('Delete this saved logo/image? The original fallback will remain on the website.')) return;
      card.dataset.pendingRemove='true';
      card.dataset.pendingSrc='';
      preview.src=original;
      url.value=original;
      card.dataset.deletedLogo='true';
    });
  });
}
function loadStaticImages(){
  db.ref('website/staticImages').once('value').then(s=>{staticImageState=s.val()||{};applyStaticImages(staticImageState);renderStaticImageManager();}).catch(err=>{console.error('Website images load error:',err);renderStaticImageManager();});
}
document.getElementById('saveStaticImagesBtn')?.addEventListener('click',()=>{
  const list=document.getElementById('adminStaticImagesList'); if(!list)return;
  const updates={...staticImageState}; let changed=0;
  list.querySelectorAll('.admin-static-image-card').forEach(card=>{const id=card.dataset.imageId;if(card.dataset.pendingRemove==='true'){
      delete updates[id];
      changed++;
    }else if(card.dataset.pendingSrc){
      updates[id]={src:card.dataset.pendingSrc,updatedAt:Date.now()};
      changed++;
    }});
  const btn=document.getElementById('saveStaticImagesBtn'); if(btn){btn.disabled=true;btn.textContent='SAVING...';}
  db.ref('website/staticImages').set(updates).then(()=>{staticImageState=updates;applyStaticImages(updates);renderStaticImageManager();alert(changed?'Website images saved successfully!':'No image changes to save.');}).catch(e=>alert('Could not save images: '+e.message)).finally(()=>{if(btn){btn.disabled=false;btn.textContent='SAVE WEBSITE IMAGES';}});
});
document.getElementById('reloadSiteImagesBtn')?.addEventListener('click',loadStaticImages);

document.querySelectorAll('.admin-sidebar button[data-admin-section]').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.admin-sidebar button').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    document.querySelectorAll('.admin-section').forEach(s => s.classList.remove('active'));
    document.getElementById(btn.getAttribute('data-admin-section')).classList.add('active');
    
    if (btn.getAttribute('data-admin-section') === 'admin-section-profiles') {
      loadUserProfiles();
    }
    if (btn.getAttribute('data-admin-section') === 'admin-section-messages') {
      loadMessages();
    }
    if (btn.getAttribute('data-admin-section') === 'admin-section-site-images') {
      loadStaticImages();
    }
  });
});

function loadUserProfiles() {
  const list = document.getElementById('userProfileList');
  if (!list) return;
  list.innerHTML = '<p>Loading...</p>';
  db.ref('users').once('value').then(snap => {
    const data = snap.val();
    if (!data) { list.innerHTML = '<p>No user profiles yet.</p>'; return; }
    list.innerHTML = '';
    Object.entries(data).forEach(([uid, profile]) => {
      const initial = (profile.displayName || profile.email || 'U').charAt(0).toUpperCase();
      list.innerHTML += '<div class="user-profile-card">' +
        (profile.photoURL ? '<img src="' + profile.photoURL + '" alt="' + (profile.displayName || 'User') + '">' : '<div class="placeholder-avatar">' + initial + '</div>') +
        '<h5>' + (profile.displayName || 'Unknown') + '</h5>' +
        '<p>' + (profile.email || '') + '</p>' +
        (profile.bio ? '<p style="margin-top:4px;font-size:0.7rem">' + profile.bio + '</p>' : '') +
      '</div>';
    });
  }).catch(err => { list.innerHTML = '<p>Error: ' + err.message + '</p>'; });
}

function loadMessages() {
  const list = document.getElementById('messagesList');
  if (!list) return;
  list.innerHTML = '<p>Loading...</p>';
  db.ref('contacts').once('value').then(snap => {
    const data = snap.val();
    if (!data) { list.innerHTML = '<p>No messages yet.</p>'; return; }
    list.innerHTML = '';
    Object.values(data).sort((a,b) => (b.timestamp || 0) - (a.timestamp || 0)).forEach(msg => {
      const date = msg.timestamp ? new Date(msg.timestamp).toLocaleString() : 'Unknown date';
      const cleanPhone = (msg.phone || '').replace(/\D/g, '');
      list.innerHTML += '<div class="message-item">' +
        '<p><strong>' + (msg.name || 'Unknown') + '</strong> (' + (msg.phone || 'No phone') + ')</p>' +
        (msg.email ? '<p>Email: ' + msg.email + '</p>' : '') +
        (msg.service ? '<p>Service: ' + msg.service + '</p>' : '') +
        '<p>Details: ' + (msg.message || '') + '</p>' +
        '<span>' + date + '</span>' +
        '<div class="message-reply-btns">' +
          (cleanPhone ? '<a href="https://wa.me/91' + cleanPhone + '" target="_blank" class="wa"><svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor"><path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2 22l5.25-1.38c1.45.79 3.08 1.21 4.79 1.21 5.46 0 9.91-4.45 9.91-9.91C21.95 6.45 17.5 2 12.04 2z"/></svg> WhatsApp</a>' : '') +
          (msg.email ? '<a href="mailto:' + msg.email + '" target="_blank" class="mail"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/><polyline points="22,6 12,13 2,6"/></svg> Email</a>' : '') +
        '</div>' +
      '</div>';
    });
  }).catch(err => { list.innerHTML = '<p>Error: ' + err.message + '</p>'; });
}

document.getElementById('refreshProfilesBtn')?.addEventListener('click', loadUserProfiles);
document.getElementById('refreshMessagesBtn')?.addEventListener('click', loadMessages);

function loadAdminData() {
  db.ref('website').once('value').then(snapshot => {
    const data = snapshot.val() || {};
    const text = data.text || {};
    document.getElementById('edit_hero_small').value = text.hero_small || 'WE CREATE.';
    document.getElementById('edit_hero_title').value = text.hero_title || 'OMKAR GRAPHICS';
    document.getElementById('edit_hero_desc').value = text.hero_desc || 'Creative designs. Professional edits. Powerful videos. Everything you need to stand out from the crowd.';
    document.getElementById('edit_about_title').value = text.about_title || 'Turning Ideas Into Visuals.';
    document.getElementById('edit_about_p1').value = text.about_p1 || 'OMKAR GRAPHICS is a creative studio focused on professional graphics design, photo editing and video editing. We bring your vision to life with stunning visuals that captivate and impress.';
    document.getElementById('edit_about_p2').value = text.about_p2 || 'With years of experience and a passion for creativity, we deliver premium quality work that helps brands and individuals stand out. Every project is crafted with precision, creativity, and attention to detail.';
    document.getElementById('edit_cta_title').value = text.cta_title || 'LET\'S CREATE SOMETHING AMAZING.';
    document.getElementById('edit_cta_subtitle').value = text.cta_subtitle || 'Your Idea + Our Creativity = Unbeatable Result';
    document.getElementById('edit_contact_title').value = text.contact_title || 'Let\'s Work Together';
    ['0','1','2','3'].forEach(i => { const el=document.getElementById('edit_service_cat'+i); if(el) el.value=(text['service_cat'+i] || defaultServices[Number(i)].title); });
    
    // FIX: Bulletproof mapping for services from DB to Admin form
    let services = data.services || defaultServices;
    if (!Array.isArray(services)) {
      services = Object.values(services).map(s => {
        if (!s) return null;
        if (s.items && !Array.isArray(s.items)) s.items = Object.values(s.items);
        return s;
      }).filter(Boolean);
    }
    services.forEach((srv, catIdx) => { renderAdminItems(catIdx, srv); });
    renderAdminColors();
    
    const pricing = data.pricing || defaultPricing;
    renderAdminPricing(pricing);
    
    const active = document.querySelector('.admin-sidebar button.active')?.getAttribute('data-admin-section');
    if (active === 'admin-section-profiles') loadUserProfiles();
    if (active === 'admin-section-messages') loadMessages();
    if (active === 'admin-section-site-images') loadStaticImages();
  }).catch(err => { console.error('Admin data load error:', err); });
}

function renderAdminPricing(pricing) {
  const list = document.getElementById('adminPricingList');
  list.innerHTML = '';
  pricing.forEach((p, i) => {
    list.innerHTML += '<div class="admin-item-box">' +
      '<input type="text" class="admin-pkg-title" value="' + (p.title || '') + '" placeholder="Package Title" style="width:100%;margin-bottom:8px;padding:8px;background:var(--bg-1);border:1px solid var(--border);border-radius:4px;color:var(--white)">' +
      '<input type="text" class="admin-pkg-price" value="' + (p.price || '') + '" placeholder="Price (e.g. ₹299+)" style="width:100%;margin-bottom:8px;padding:8px;background:var(--bg-1);border:1px solid var(--border);border-radius:4px;color:var(--white)">' +
      '<textarea class="admin-pkg-features" placeholder="Comma separated features" style="width:100%;padding:8px;background:var(--bg-1);border:1px solid var(--border);border-radius:4px;color:var(--white)">' + (p.features || '') + '</textarea>' +
      '<label style="display:flex;align-items:center;gap:5px;margin-top:5px;font-size:0.8rem;"><input type="checkbox" class="admin-pkg-popular" ' + (p.popular ? 'checked' : '') + '> Popular Package</label>' +
    '</div>';
  });
}
document.getElementById('savePricingBtn').addEventListener('click', () => {
  const pricing = [];
  document.querySelectorAll('#adminPricingList .admin-item-box').forEach(box => {
    pricing.push({
      title: box.querySelector('.admin-pkg-title').value,
      price: box.querySelector('.admin-pkg-price').value,
      features: box.querySelector('.admin-pkg-features').value,
      popular: box.querySelector('.admin-pkg-popular').checked
    });
  });
  db.ref('website/pricing').set(pricing).then(() => alert('Packages saved! Live on website now.'));
});

db.ref('website/pricing').on('value', snap => {
  const pricing = snap.val() || defaultPricing;
  renderPricing(pricing);
});
function renderPricing(pricing) {
  const grid = document.getElementById('pricingGrid');
  grid.innerHTML = '';
  pricing.forEach(p => {
    const featuresHtml = p.features.split(',').map(f => '<li>✓ ' + f.trim() + '</li>').join('');
    var waMsg = encodeURIComponent('Hi OMKAR GRAPHICS! I am interested in the ' + p.title + ' package (' + p.price + '). Please provide more details.');
    grid.innerHTML += '<div class="pricing-card ' + (p.popular ? 'popular' : '') + '">' +
      (p.popular ? '<div class="popular-badge">POPULAR</div>' : '') +
      '<div class="pricing-icon"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#1687FF" stroke-width="2"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg></div>' +
      '<h3>' + p.title + '</h3>' +
      '<p class="price-sub">Starting from</p>' +
      '<div class="pricing-price">' + p.price + '</div>' +
      '<ul class="pricing-features">' + featuresHtml + '</ul>' +
      '<a href="https://wa.me/918263947715?text=' + waMsg + '" target="_blank" class="pricing-btn">GET STARTED</a>' +
    '</div>';
  });
}

document.getElementById('adminBannerInput').addEventListener('change', (e) => {
  const file = e.target.files[0];
  if (!file) return;
  const preview = document.getElementById('adminBannerPreview');
  preview.innerHTML = '<div class="img-overlay"><span>Processing...</span></div>';
  
  const reader = new FileReader();
  reader.onload = function(ev) {
    const base64String = ev.target.result;
    db.ref('website/settings/heroBanner').set(base64String).then(() => {
      preview.style.backgroundImage = 'url(' + base64String + ')';
      preview.innerHTML = '<div class="img-overlay"><span>Banner Preview</span></div>';
    });
  };
  reader.onerror = function(err) {
    alert('Error reading file.');
    preview.innerHTML = '<div class="img-overlay"><span>Banner Preview</span></div>';
  };
  reader.readAsDataURL(file);
});
document.getElementById('removeBannerBtn').addEventListener('click', () => {
  db.ref('website/settings/heroBanner').remove().then(() => {
    document.getElementById('adminBannerPreview').style.backgroundImage = 'none';
    alert('Banner removed!');
  });
});
db.ref('website/settings/heroBanner').on('value', snap => {
  const url = snap.val();
  if (url) {
    document.getElementById('heroBg').style.backgroundImage = 'url(' + url + ')';
    const adminPrev = document.getElementById('adminBannerPreview');
    if (adminPrev) { adminPrev.style.backgroundImage = 'url(' + url + ')'; }
  } else {
    document.getElementById('heroBg').style.backgroundImage = 'none';
    const adminPrev = document.getElementById('adminBannerPreview');
    if (adminPrev) adminPrev.style.backgroundImage = 'none';
  }
});


function escapeHtmlAttr(v){ return String(v ?? '').replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;').replace(/>/g,'&gt;'); }
function detectMediaTypeFromUrl(url, selected){
  const u=String(url||'').trim();
  if(selected && ['youtube','instagram','url'].includes(selected)) return selected;
  if(/youtu\.be\//i.test(u)||/youtube\.com\/(watch|shorts|embed)/i.test(u)) return 'youtube';
  if(/instagram\.com\//i.test(u)) return 'instagram';
  if(/\.(mp4|webm|ogg|mov)(\?|$)/i.test(u)) return 'video';
  return 'url';
}
function youtubeEmbedUrl(url){
  try{
    const u=new URL(url);
    let id=u.searchParams.get('v');
    if(!id && /youtu\.be$/i.test(u.hostname)) id=u.pathname.slice(1).split('/')[0];
    if(!id && u.pathname.includes('/shorts/')) id=u.pathname.split('/shorts/')[1].split(/[/?]/)[0];
    if(!id && u.pathname.includes('/embed/')) id=u.pathname.split('/embed/')[1].split(/[/?]/)[0];
    return id ? 'https://www.youtube.com/embed/'+id+'?rel=0' : url;
  }catch(e){ return url; }
}

function renderAdminItems(catIdx, srv) {
  const container = document.getElementById('admin-items-' + catIdx);
  if (!container) return;
  container.innerHTML = '';
  if (!srv) return;
  const catTitleInput = document.getElementById('edit_service_cat' + catIdx);
  if (catTitleInput) catTitleInput.value = srv.title || '';
  if (!srv.items) srv.items = [];
  srv.items.forEach((item, itemIdx) => {
    let imgHtml = '';
    const existingMedia = Array.isArray(item.media) ? item.media : [
      ...(item.images || []).map(src => ({type:'image', src})),
      ...(item.videos || []).map(src => ({type:'video', src}))
    ];
    for (let i = 0; i < 4; i++) {
      const media = existingMedia[i] || {type:'', src:''};
      const type = media.type || (media.src && media.src.startsWith('data:video/') ? 'video' : 'image');
      const isVideo = type === 'video';
      const isUrlLike = ['youtube','instagram','url'].includes(type);
      const previewSrc = (!isUrlLike && media.src) ? media.src : '';
      imgHtml += '<label class="admin-image-upload-box admin-media-upload-box" data-cat="' + catIdx + '" data-item="' + itemIdx + '" data-media="' + i + '" data-media-src="' + escapeHtmlAttr(media.src || '') + '" data-media-type="' + escapeHtmlAttr(type || '') + '">' +
        '<img src="' + (!isVideo ? previewSrc : '') + '" class="admin-preview" style="' + (!isVideo && previewSrc ? '' : 'display:none') + '" onerror="this.style.display=\'none\'">' +
        '<video src="' + (isVideo ? (media.src || '') : '') + '" class="admin-video-preview" muted playsinline controls style="' + (isVideo && media.src ? '' : 'display:none') + '"></video>' +
        '<div class="admin-external-preview" style="' + (isUrlLike && media.src ? '' : 'display:none') + '">🔗 ' + (type || 'URL') + '</div>' +
        '<span class="admin-media-source-label">Media type</span>' +
        '<select class="admin-media-type"><option value="image" ' + (type==='image'?'selected':'') + '>Photo / Image</option><option value="video" ' + (type==='video'?'selected':'') + '>Video file</option><option value="youtube" ' + (type==='youtube'?'selected':'') + '>YouTube URL</option><option value="instagram" ' + (type==='instagram'?'selected':'') + '>Instagram URL</option><option value="url" ' + (type==='url'?'selected':'') + '>Other URL</option></select>' +
        '<input type="file" class="admin-upload" accept="image/*,video/*" data-cat="' + catIdx + '" data-item="' + itemIdx + '" data-media="' + i + '">' +
        '<input type="url" class="admin-media-url" value="' + escapeHtmlAttr(media.src || '') + '" placeholder="Paste photo/video/YouTube/Instagram URL">' +
        '<button type="button" class="admin-media-url-btn">Use URL</button>' +
        '<span class="upload-label">' + (media.src ? (isVideo ? 'Change Video' : isUrlLike ? 'Change URL' : 'Change Image') : 'Upload / Paste Media ' + (i+1)) + '</span>' +
        '<div class="admin-media-price-wrap"><small style="display:block;margin:4px 0 5px;color:var(--muted);font-weight:700;">Price for Photo/Video ' + (i+1) + '</small><input type="text" class="admin-media-price" value="' + getMediaPrice(media, item, i) + '" placeholder="e.g. ₹499+"> </div><div class="admin-db-media-note">Saved in Realtime Database</div>' +
        '<button type="button" class="admin-image-clear" title="Remove this media" style="' + (media.src ? '' : 'display:none;') + '">Remove</button>' +
      '</label>';
    }
    const div = document.createElement('div');
    div.className = 'admin-item-box';
    div.setAttribute('data-cat', catIdx);
    div.setAttribute('data-item', itemIdx);
    div.innerHTML = '<button class="admin-item-delete">×</button>' +
      '<input type="text" class="admin-item-name" value="' + (item.name || '') + '" placeholder="Item / Design Name" style="width:100%;margin-bottom:8px;padding:8px;background:var(--bg-1);border:1px solid var(--border);border-radius:4px;color:var(--white)">' +
      '<input type="text" class="admin-item-price" value="' + (item.price || '') + '" placeholder="Price (e.g. ₹499+)" style="width:100%;margin-bottom:8px;padding:8px;background:var(--bg-1);border:1px solid var(--border);border-radius:4px;color:var(--white)">' +
      '<textarea class="admin-item-desc" placeholder="Description" style="width:100%;margin-bottom:8px;padding:8px;background:var(--bg-1);border:1px solid var(--border);border-radius:4px;color:var(--white)">' + (item.desc || '') + '</textarea>' +
      '<div class="admin-image-upload-group">' + imgHtml + '</div>';
    container.appendChild(div);
  });

  container.querySelectorAll('.admin-upload').forEach(inp => {
    inp.addEventListener('change', handleMediaUpload);
  });
  bindMediaUrlControls(container);
  container.querySelectorAll('.admin-image-clear').forEach(btn => {
    btn.addEventListener('click', (ev) => {
      ev.preventDefault(); ev.stopPropagation();
      const label = btn.closest('.admin-image-upload-box');
      const img = label.querySelector('img.admin-preview');
      const video = label.querySelector('.admin-video-preview');
      const input = label.querySelector('.admin-upload');
      if (img) { img.src = ''; img.style.display = 'none'; }
      if (video) { video.pause(); video.removeAttribute('src'); video.load(); video.style.display = 'none'; }
      if (input) input.value = '';
      const urlInput = label.querySelector('.admin-media-url'); if (urlInput) urlInput.value = '';
      const ext = label.querySelector('.admin-external-preview'); if (ext) { ext.style.display='none'; ext.textContent=''; }
      label.dataset.mediaSrc = '';
      label.dataset.mediaType = '';
      label.dataset.uploading = 'false';
      btn.style.display = 'none';
      const idx = parseInt(label.getAttribute('data-media')) + 1;
      const span = label.querySelector('.upload-label');
      if (span) span.textContent = 'Upload Image / Video ' + idx;
      const cat = Number(label.dataset.cat), itemIdx = Number(label.dataset.item), mediaIdx = Number(label.dataset.media);
      db.ref('website/services/' + cat + '/items/' + itemIdx + '/media/' + mediaIdx).remove().catch(err => console.warn('Media remove failed; Save Category can retry.', err));
    });
  });
  container.querySelectorAll('.admin-item-delete').forEach(btn => {
    btn.addEventListener('click', () => btn.closest('.admin-item-box').remove());
  });
}


function bindMediaUrlControls(root){
  root.querySelectorAll('.admin-media-url-btn').forEach(btn=>{
    btn.addEventListener('click', async (ev)=>{
      ev.preventDefault(); ev.stopPropagation();
      const label=btn.closest('.admin-media-upload-box');
      const urlInput=label.querySelector('.admin-media-url');
      const select=label.querySelector('.admin-media-type');
      const url=(urlInput.value||'').trim();
      if(!url){ alert('Please paste a media URL first.'); return; }
      const type=detectMediaTypeFromUrl(url,select.value);
      select.value=type;
      label.dataset.mediaSrc=url; label.dataset.mediaType=type; label.dataset.uploading='false';
      const img=label.querySelector('.admin-preview'), video=label.querySelector('.admin-video-preview'), ext=label.querySelector('.admin-external-preview');
      if(img){img.style.display='none';img.src='';}
      if(video){video.pause();video.removeAttribute('src');video.load();video.style.display='none';}
      if(ext){ext.style.display='none';ext.textContent='';}
      if(type==='image'){
        if(img){img.src=url;img.style.display='block';}
      }else if(type==='video'){
        if(video){video.src=url;video.style.display='block';video.load();}
      }else{
        if(ext){ext.style.display='flex';ext.textContent=type==='youtube'?'▶ YouTube URL':type==='instagram'?'◎ Instagram URL':'🔗 External URL';}
      }
      const span=label.querySelector('.upload-label'); if(span) span.textContent='URL Ready ✓';
      const clear=label.querySelector('.admin-image-clear'); if(clear) clear.style.display='inline-flex';
      const priceEl=label.querySelector('.admin-media-price');
      const price=(priceEl?.value||'').trim()||getDefaultMediaPrice(label.closest('.admin-item-box')?.querySelector('.admin-item-name')?.value.trim()||'',Number(label.dataset.media||0));
      label.dataset.mediaPrice=price;
      const cat=Number(label.dataset.cat), itemIndex=Number(label.dataset.item), mediaIndex=Number(label.dataset.media);
      try{
        const snap=await db.ref('website/services/'+cat+'/items/'+itemIndex).once('value');
        if(snap.exists()){
          await db.ref('website/services/'+cat+'/items/'+itemIndex+'/media/'+mediaIndex).set({type,src:url,price});
          if(span) span.textContent='URL Saved ✓';
        }else if(span) span.textContent='URL Ready — Save Category';
      }catch(err){ console.warn(err); if(span) span.textContent='URL Ready — Save Category'; }
    });
  });
  root.querySelectorAll('.admin-media-type').forEach(sel=>sel.addEventListener('change',()=>{
    const label=sel.closest('.admin-media-upload-box');
    const url=label.querySelector('.admin-media-url')?.value.trim();
    if(url) label.dataset.mediaType=detectMediaTypeFromUrl(url,sel.value);
  }));
}

function handleMediaUpload(e) {
  e.preventDefault();
  e.stopPropagation();
  const input = e.target;
  const file = input.files && input.files[0];
  if (!file) return;

  const maxBytes = 50 * 1024 * 1024;
  if (file.size > maxBytes) {
    alert('Maximum file size is 50 MB.');
    input.value = '';
    return;
  }
  if (!file.type.startsWith('image/') && !file.type.startsWith('video/')) {
    alert('Only image and video files are allowed.');
    input.value = '';
    return;
  }
  if (!auth.currentUser || !auth.currentUser.isAdmin) {
    alert('Admin login required.');
    input.value = '';
    return;
  }

  const label = input.closest('.admin-media-upload-box');
  const preview = label.querySelector('img.admin-preview');
  const video = label.querySelector('.admin-video-preview');
  const span = label.querySelector('.upload-label');
  const clearBtn = label.querySelector('.admin-image-clear');
  const priceEl = label.querySelector('.admin-media-price');
  const cat = Number(input.dataset.cat);
  const itemIndex = Number(input.dataset.item);
  const mediaIndex = Number(input.dataset.media);
  const previousSrc = label.dataset.mediaSrc || '';
  const previousType = label.dataset.mediaType || '';

  label.dataset.previousSrc = previousSrc;
  label.dataset.previousType = previousType;
  label.dataset.uploading = 'true';
  span.textContent = 'Reading file...';

  const reader = new FileReader();
  reader.onload = async function() {
    const dataUrl = reader.result;
    const type = file.type.startsWith('video/') ? 'video' : 'image';
    const typeSelect = label.querySelector('.admin-media-type'); if (typeSelect) typeSelect.value = type;
    const urlInput = label.querySelector('.admin-media-url'); if (urlInput) urlInput.value = '';
    const ext = label.querySelector('.admin-external-preview'); if (ext) { ext.style.display='none'; ext.textContent=''; }
    const price = (priceEl?.value || '').trim() || getDefaultMediaPrice(
      label.closest('.admin-item-box')?.querySelector('.admin-item-name')?.value.trim() || '', mediaIndex
    );

    // Preview immediately from the same data that will be stored in Realtime Database.
    if (type === 'video') {
      if (preview) { preview.removeAttribute('src'); preview.style.display = 'none'; }
      if (video) { video.src = dataUrl; video.style.display = 'block'; video.load(); }
      span.textContent = 'Video Ready';
    } else {
      if (video) { video.pause(); video.removeAttribute('src'); video.load(); video.style.display = 'none'; }
      if (preview) { preview.src = dataUrl; preview.style.display = 'block'; }
      span.textContent = 'Image Ready';
    }
    label.dataset.mediaType = type;
    label.dataset.mediaSrc = dataUrl;
    label.dataset.mediaPrice = price;
    label.dataset.uploading = 'false';
    if (clearBtn) clearBtn.style.display = 'inline-flex';

    // Persist directly in SQLite database for existing items.
    // No SQLite/Flask Storage is used for service media.
    try {
      const itemSnap = await db.ref('website/services/' + cat + '/items/' + itemIndex).once('value');
      if (itemSnap.exists()) {
        const itemData = itemSnap.val() || {};
        let mediaList = Array.isArray(itemData.media) ? itemData.media.slice() : [];
        while (mediaList.length <= mediaIndex) mediaList.push(null);
        mediaList[mediaIndex] = { type, src: dataUrl, price };
        await db.ref('website/services/' + cat + '/items/' + itemIndex + '/media/' + mediaIndex).set(mediaList[mediaIndex]);
        span.textContent = type === 'video' ? 'Video Saved ✓' : 'Image Saved ✓';
      } else {
        span.textContent = type === 'video' ? 'Video Ready — Save Category' : 'Image Ready — Save Category';
      }
    } catch (err) {
      console.error('Realtime Database media save error:', err);
      // Keep the new data in the form so Save Category can retry; never delete the old database value here.
      span.textContent = type === 'video' ? 'Video Ready — Save Category' : 'Image Ready — Save Category';
      alert('Media loaded, but direct database save failed. Tap Save Category to retry.');
    }
  };
  reader.onerror = function() {
    label.dataset.uploading = 'false';
    span.textContent = 'Upload failed — Retry';
    input.value = '';
    alert('Could not read this file. Please try again.');
  };
  reader.readAsDataURL(file);
}

document.querySelectorAll('.admin-add-item-btn').forEach(btn => {
  if(btn.id === 'addColorBtn') return;
  
  btn.addEventListener('click', () => {
    const cat = btn.getAttribute('data-cat');
    const container = document.getElementById('admin-items-' + cat);
    const newItemIdx = container.children.length;
    let imgHtml = '';
    for (let i = 0; i < 4; i++) {
      imgHtml += '<label class="admin-image-upload-box admin-media-upload-box" data-cat="' + cat + '" data-item="' + newItemIdx + '" data-media="' + i + '" data-media-src="" data-media-type="">' +
        '<img class="admin-preview" style="display:none" onerror="this.style.display=\'none\'">' +
        '<video class="admin-video-preview" muted playsinline controls style="display:none"></video>' +
        '<div class="admin-external-preview" style="display:none"></div>' +
        '<span class="admin-media-source-label">Media type</span>' +
        '<select class="admin-media-type"><option value="image">Photo / Image</option><option value="video">Video file</option><option value="youtube">YouTube URL</option><option value="instagram">Instagram URL</option><option value="url">Other URL</option></select>' +
        '<input type="file" class="admin-upload" accept="image/*,video/*" data-cat="' + cat + '" data-item="' + newItemIdx + '" data-media="' + i + '">' +
        '<input type="url" class="admin-media-url" placeholder="Paste photo/video/YouTube/Instagram URL">' +
        '<button type="button" class="admin-media-url-btn">Use URL</button>' +
        '<span class="upload-label">Upload / Paste Media ' + (i+1) + '</span>' +
        '<div class="admin-media-price-wrap"><small style="display:block;margin:4px 0 5px;color:var(--muted);font-weight:700;">Price for Photo/Video ' + (i+1) + '</small><input type="text" class="admin-media-price" placeholder="e.g. ₹499+"> </div><div class="admin-db-media-note">Saved in Realtime Database</div>' +
        '<button type="button" class="admin-image-clear" title="Remove this media" style="display:none;">Remove</button>' +
      '</label>';
    }
    const div = document.createElement('div');
    div.className = 'admin-item-box';
    div.setAttribute('data-cat', cat);
    div.setAttribute('data-item', newItemIdx);
    div.innerHTML = '<button class="admin-item-delete">×</button>' +
      '<input type="text" class="admin-item-name" placeholder="Item / Design Name" style="width:100%;margin-bottom:8px;padding:8px;background:var(--bg-1);border:1px solid var(--border);border-radius:4px;color:var(--white)">' +
      '<input type="text" class="admin-item-price" placeholder="Price (e.g. ₹499+)" style="width:100%;margin-bottom:8px;padding:8px;background:var(--bg-1);border:1px solid var(--border);border-radius:4px;color:var(--white)">' +
      '<textarea class="admin-item-desc" placeholder="Description" style="width:100%;margin-bottom:8px;padding:8px;background:var(--bg-1);border:1px solid var(--border);border-radius:4px;color:var(--white)"></textarea>' +
      '<div class="admin-image-upload-group">' + imgHtml + '</div>';
    container.appendChild(div);
    div.querySelector('.admin-item-delete').addEventListener('click', () => div.remove());
    div.querySelectorAll('.admin-upload').forEach(inp => inp.addEventListener('change', handleMediaUpload));
    bindMediaUrlControls(div);
    div.querySelectorAll('.admin-image-clear').forEach(btn => btn.addEventListener('click', (ev) => {
      ev.preventDefault(); ev.stopPropagation();
      const label = btn.closest('.admin-image-upload-box');
      const img = label.querySelector('img.admin-preview');
      const video = label.querySelector('.admin-video-preview');
      const input = label.querySelector('.admin-upload');
      if (img) { img.src = ''; img.style.display = 'none'; }
      if (video) { video.pause(); video.removeAttribute('src'); video.load(); video.style.display = 'none'; }
      if (input) input.value = '';
      const urlInput = label.querySelector('.admin-media-url'); if (urlInput) urlInput.value = '';
      const ext = label.querySelector('.admin-external-preview'); if (ext) { ext.style.display='none'; ext.textContent=''; }
      label.dataset.mediaSrc = '';
      label.dataset.mediaType = '';
      label.dataset.uploading = 'false';
      btn.style.display = 'none';
      const idx = parseInt(label.getAttribute('data-media')) + 1;
      const span = label.querySelector('.upload-label');
      if (span) span.textContent = 'Upload Image / Video ' + idx;
      const cat = Number(label.dataset.cat), itemIdx = Number(label.dataset.item), mediaIdx = Number(label.dataset.media);
      db.ref('website/services/' + cat + '/items/' + itemIdx + '/media/' + mediaIdx).remove().catch(err => console.warn('Media remove failed; Save Category can retry.', err));
    }));
  });
});

function renderServiceCategoryManager(){
  const list=document.getElementById('serviceCategoryList'); if(!list) return;
  list.innerHTML='';
  (currentServices||[]).forEach((srv,i)=>{
    list.innerHTML += '<div style="display:flex;gap:8px;align-items:center;margin:6px 0;flex-wrap:wrap;">' +
      '<span style="min-width:24px;font-weight:700;">'+(i+1)+'.</span>' +
      '<input class="service-cat-manager-input" data-cat="'+i+'" value="'+String(srv.title||'').replace(/"/g,'&quot;')+'" style="flex:1;min-width:180px;">' +
      (i>=4 ? '<button type="button" class="admin-danger service-cat-delete" data-cat="'+i+'">DELETE</button>' : '') +
      '</div>';
  });
}

document.getElementById('addServiceCategoryBtn')?.addEventListener('click', async () => {
  const input=document.getElementById('new_service_category');
  const title=(input?.value||'').trim();
  if(!title){ alert('Enter category name.'); return; }
  const snap=await db.ref('website/services').once('value');
  let services=snap.val(); services=Array.isArray(services)?services:(services?Object.values(services):[]);
  services.push({title,icon:'',items:[]});
  await db.ref('website/services').set(services);
  input.value='';
  alert('New service category added!');
});

document.getElementById('serviceCategoryList')?.addEventListener('click', async e => {
  const btn=e.target.closest('.service-cat-delete'); if(!btn) return;
  const idx=Number(btn.dataset.cat); if(idx<4) return;
  if(!confirm('Delete this service category and its designs?')) return;
  const snap=await db.ref('website/services').once('value');
  let services=snap.val(); services=Array.isArray(services)?services:(services?Object.values(services):[]);
  services.splice(idx,1); await db.ref('website/services').set(services);
});

document.getElementById('serviceCategoryList')?.addEventListener('change', async e => {
  const input=e.target.closest('.service-cat-manager-input'); if(!input) return;
  const idx=Number(input.dataset.cat); const title=input.value.trim(); if(!title) return;
  const snap=await db.ref('website/services').once('value');
  let services=snap.val(); services=Array.isArray(services)?services:(services?Object.values(services):[]);
  if(services[idx]) services[idx].title=title; await db.ref('website/services').set(services);
});

function renderAdminReviews(reviews){
  const list=document.getElementById('adminReviewsList'); if(!list) return;
  list.innerHTML='';
  (reviews||[]).forEach((r,i)=>{
    list.innerHTML += '<div class="admin-item-box review-admin-box" data-review="'+i+'">' +
      '<button type="button" class="admin-item-delete review-delete" data-review="'+i+'">×</button>' +
      '<input class="admin-review-name" value="'+String(r.name||'').replace(/"/g,'&quot;')+'" placeholder="Client Name">' +
      '<input class="admin-review-role" value="'+String(r.role||'').replace(/"/g,'&quot;')+'" placeholder="Role / Work">' +
      '<input class="admin-review-rating" type="number" min="1" max="5" value="'+(r.rating||5)+'" placeholder="Rating 1-5">' +
      '<textarea class="admin-review-text" rows="3" placeholder="Client review">'+String(r.text||'')+'</textarea>' +
      '</div>';
  });
}

db.ref('website/reviews').on('value', snap => {
  const data=snap.val();
  const reviews=(data && ((Array.isArray(data) && data.length) || (!Array.isArray(data) && Object.keys(data).length))) ? (Array.isArray(data)?data:Object.values(data)) : defaultReviews;
  renderClientReviews(reviews);
  renderAdminReviews(reviews);
});

function renderClientReviews(reviews){
  renderClientReviewsMarquee(reviews || []);
}

document.getElementById('addReviewBtn')?.addEventListener('click',()=>{
  const list=document.getElementById('adminReviewsList');
  const i=list.querySelectorAll('.review-admin-box').length;
  list.insertAdjacentHTML('beforeend','<div class="admin-item-box review-admin-box" data-review="'+i+'"><button type="button" class="admin-item-delete review-delete">×</button><input class="admin-review-name" placeholder="Client Name"><input class="admin-review-role" placeholder="Role / Work"><input class="admin-review-rating" type="number" min="1" max="5" value="5"><textarea class="admin-review-text" rows="3" placeholder="Client review"></textarea></div>');
});
document.getElementById('adminReviewsList')?.addEventListener('click',e=>{const b=e.target.closest('.review-delete');if(b)b.closest('.review-admin-box').remove();});
document.getElementById('saveReviewsBtn')?.addEventListener('click',()=>{
  const reviews=[]; document.querySelectorAll('#adminReviewsList .review-admin-box').forEach(box=>{reviews.push({name:box.querySelector('.admin-review-name').value.trim(),role:box.querySelector('.admin-review-role').value.trim(),rating:Math.max(1,Math.min(5,Number(box.querySelector('.admin-review-rating').value)||5)),text:box.querySelector('.admin-review-text').value.trim()});});
  db.ref('website/reviews').set(reviews).then(()=>alert('Client Reviews saved! Live on website now.'));
});

document.getElementById('saveTextBtn').addEventListener('click', () => {
  db.ref('website/text').set({
    hero_small: document.getElementById('edit_hero_small').value,
    hero_title: document.getElementById('edit_hero_title').value,
    hero_desc: document.getElementById('edit_hero_desc').value,
    about_title: document.getElementById('edit_about_title').value,
    about_p1: document.getElementById('edit_about_p1').value,
    about_p2: document.getElementById('edit_about_p2').value,
    cta_title: document.getElementById('edit_cta_title').value,
    cta_subtitle: document.getElementById('edit_cta_subtitle').value,
    contact_title: document.getElementById('edit_contact_title').value,
    service_cat0: document.getElementById('edit_service_cat0').value,
    service_cat1: document.getElementById('edit_service_cat1').value,
    service_cat2: document.getElementById('edit_service_cat2').value,
    service_cat3: document.getElementById('edit_service_cat3').value
  }).then(() => {
    db.ref('website/sectionVisibility').set({
      herobar: document.getElementById('vis_herobar').checked,
      stats: document.getElementById('vis_stats').checked,
      reviews: document.getElementById('vis_reviews').checked,
      cta: document.getElementById('vis_cta').checked,
      skills: document.getElementById('vis_skills').checked
    }).then(() => alert('Text & Visibility saved! Live on website now.'));
  });
});

document.querySelectorAll('[data-save-cat]').forEach(btn => {
  btn.addEventListener('click', () => {
    const cat = parseInt(btn.getAttribute('data-save-cat'));
    const container = document.getElementById('admin-items-' + cat);
    const pending = container.querySelectorAll('.admin-media-upload-box[data-uploading="true"]');
    if (pending.length) {
      alert('Please wait until all image/video uploads finish.');
      return;
    }
    const items = [];
    container.querySelectorAll('.admin-item-box').forEach(box => {
      const name = box.querySelector('.admin-item-name').value.trim();
      const desc = box.querySelector('.admin-item-desc').value.trim();
      const media = [];
      const images = [];
      const videos = [];
      box.querySelectorAll('.admin-media-upload-box').forEach(label => {
        const mediaIndex = Number(label.dataset.media || 0);
        const oldItem = (currentServices[cat] && currentServices[cat].items && currentServices[cat].items[Number(box.dataset.item||0)]) || {};
        const oldMedia = Array.isArray(oldItem.media) ? oldItem.media[mediaIndex] : null;
        const urlInput = label.querySelector('.admin-media-url');
        const typedUrl = urlInput ? urlInput.value.trim() : '';
        const src = label.dataset.mediaSrc || typedUrl || (oldMedia && oldMedia.src) || '';
        const selectedType = label.querySelector('.admin-media-type')?.value || '';
        const type = label.dataset.mediaType || (selectedType && src ? detectMediaTypeFromUrl(src, selectedType) : '') || (oldMedia && oldMedia.type) || '';
        const priceEl = label.querySelector('.admin-media-price');
        const mediaPrice = priceEl ? priceEl.value.trim() : '';
        const finalMediaPrice = mediaPrice || getDefaultMediaPrice(name, mediaIndex);
        if (src && type) {
          media.push({type, src, price: finalMediaPrice});
          if (type === 'image') images.push(src);
          if (type === 'video') videos.push(src);
        } else {
          const imgEl = label.querySelector('img.admin-preview');
          const videoEl = label.querySelector('video.admin-video-preview');
          const imgSrc = imgEl && imgEl.src && (imgEl.src.startsWith('http') || imgEl.src.startsWith('data:image')) ? imgEl.src : '';
          const videoSrc = videoEl && videoEl.src && (videoEl.src.startsWith('http') || videoEl.src.startsWith('data:video')) ? videoEl.src : '';
          const fallbackPrice = priceEl ? priceEl.value.trim() : '';
          if (imgSrc) { media.push({type:'image', src:imgSrc, price:fallbackPrice || getDefaultMediaPrice(name, mediaIndex)}); images.push(imgSrc); }
          else if (videoSrc) { media.push({type:'video', src:videoSrc, price:fallbackPrice || getDefaultMediaPrice(name, mediaIndex)}); videos.push(videoSrc); }
        }
      });
      if (name) items.push({ name, price: media[0]?.price || getDefaultServicePrice(name), desc, images, videos, media });
    });
    db.ref('website/services').once('value').then(snap => {
      let existing = snap.val();
      let services = Array.isArray(existing) ? existing : (existing ? Object.values(existing) : []);
      services = services.map(s => { if(s && s.items && !Array.isArray(s.items)) s.items=Object.values(s.items); return s; });
      while(services.length < defaultServices.length) services.push({...defaultServices[services.length], items:(defaultServices[services.length].items||[]).map(x=>({...x}))});
      services = services.map((s,i)=>s || {...defaultServices[i],items:[]});
      const categoryTitle = (document.getElementById('edit_service_cat' + cat)?.value || '').trim() || defaultServices[cat].title;
      if (services[cat]) {
        services[cat].title = categoryTitle;
        services[cat].items = items;
      } else {
        services[cat] = { title: categoryTitle, icon: defaultServices[cat].icon, items: items };
      }
      db.ref('website/services').set(services).then(() => alert('Saved! Live on website now.'));
    });
  });
});

function renderAdminColors() {
  const list = document.getElementById('adminColorList');
  if (!list) return;
  list.innerHTML = '';
  currentColors.forEach((c, i) => {
    const isHidden = c.hidden || false;
    list.innerHTML += '<div class="admin-color-item" data-idx="' + i + '" style="' + (isHidden ? 'opacity:0.5;' : '') + '">' +
      '<div class="admin-color-preview" style="background:linear-gradient(135deg,' + c.primary + ',' + c.accent + ')"></div>' +
      '<p>' + c.name + '</p>' +
      '<div style="display:flex;gap:5px;justify-content:center">' +
        '<input type="color" data-idx="' + i + '" data-type="primary" value="' + c.primary + '" class="admin-color-edit">' +
        '<input type="color" data-idx="' + i + '" data-type="accent" value="' + c.accent + '" class="admin-color-edit">' +
      '</div>' +
      '<div style="display:flex;gap:5px;justify-content:center;margin-top:8px;">' +
        '<button class="admin-toggle-hide-btn" data-idx="' + i + '" style="padding:4px 8px;font-size:0.7rem;background:' + (isHidden ? 'rgba(255,184,0,0.2)' : 'rgba(22,135,255,0.2)') + ';border:1px solid ' + (isHidden ? '#FFB800' : '#1687FF') + ';color:' + (isHidden ? '#FFB800' : '#1687FF') + ';border-radius:4px;cursor:pointer;">' + (isHidden ? 'Unhide' : 'Hide') + '</button>' +
        '<button class="admin-delete-color-btn" data-idx="' + i + '" style="padding:4px 8px;font-size:0.7rem;background:rgba(255,68,102,0.2);border:1px solid #ff4466;color:#ff4466;border-radius:4px;cursor:pointer;">Delete</button>' +
      '</div>' +
    '</div>';
  });
  
  list.querySelectorAll('.admin-delete-color-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
      const idx = parseInt(e.target.getAttribute('data-idx'));
      if (confirm('Delete this color?')) {
        currentColors.splice(idx, 1);
        renderAdminColors();
      }
    });
  });
  
  list.querySelectorAll('.admin-toggle-hide-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
      const idx = parseInt(e.target.getAttribute('data-idx'));
      if (currentColors[idx]) {
        currentColors[idx].hidden = !currentColors[idx].hidden;
        renderAdminColors();
      }
    });
  });
}

document.getElementById('addColorBtn').addEventListener('click', () => {
  currentColors.push({ name: 'New Color ' + (currentColors.length + 1), primary: '#FFFFFF', accent: '#000000', hidden: false });
  renderAdminColors();
});

document.getElementById('saveColorsBtn').addEventListener('click', () => {
  const updated = [...currentColors];
  document.querySelectorAll('.admin-color-item').forEach(item => {
    const idx = parseInt(item.getAttribute('data-idx'));
    updated[idx].primary = item.querySelector('[data-type="primary"]').value;
    updated[idx].accent = item.querySelector('[data-type="accent"]').value;
  });
  currentColors = updated; renderHeaderColors(); if(currentColors[activeColorIdx]) applyColor(currentColors[activeColorIdx].primary,currentColors[activeColorIdx].accent); db.ref('website/colors').set(updated).then(() => alert('Colors saved! Live on website now.')).catch(e => alert('Could not save colors: '+e.message));
});

const defaultWebsiteText = {
  hero_small:'WE CREATE.', hero_title:'OMKAR GRAPHICS',
  hero_desc:'Creative designs. Professional edits. Powerful videos. Everything you need to stand out from the crowd.',
  about_title:'Turning Ideas Into Visuals.',
  about_p1:'OMKAR GRAPHICS is a creative studio focused on professional graphics design, photo editing and video editing. We bring your vision to life with stunning visuals that captivate and impress.',
  about_p2:'With years of experience and a passion for creativity, we deliver premium quality work that helps brands and individuals stand out. Every project is crafted with precision, creativity, and attention to detail.',
  cta_title:'LET\'S CREATE SOMETHING AMAZING.', cta_subtitle:'Your Idea + Our Creativity = Unbeatable Result', contact_title:'Let\'s Work Together'
};
db.ref('website/text').on('value', snap => {
  const data = snap.val() || {};
  Object.keys(defaultWebsiteText).forEach(key => {
    const value = (data[key] !== undefined && data[key] !== null && String(data[key]).trim() !== '') ? data[key] : defaultWebsiteText[key];
    const el = document.querySelector('[data-key="' + key + '"]');
    if (el) el.innerText = value;
  });
});

// FIX: Bulletproof fetching & mapping of Services from DB
db.ref('website/services').on('value', snap => {
  const data = snap.val();
  if (!data) {
    currentServices = defaultServices.map(s => ({...s, items:(s.items||[]).map(i=>({...i}))}));
  } else {
    const arr = Array.isArray(data) ? data : Object.values(data);
    currentServices = arr.map((srv, idx) => {
      const fallback = defaultServices[idx] || {title:'NEW CATEGORY', icon:'', items:[]};
      if (!srv) return {...fallback};
      let items = srv.items || [];
      if (!Array.isArray(items)) items = Object.values(items);
      if (!items.length && fallback.items?.length) items = fallback.items.map(i=>({...i}));
      return {...fallback, ...srv, title:srv.title || fallback.title, icon:srv.icon || fallback.icon, items};
    });
    // If a legacy DB has fewer categories, don't lose built-in categories.
    if (currentServices.length < defaultServices.length) {
      for(let i=currentServices.length;i<defaultServices.length;i++) currentServices.push({...defaultServices[i],items:(defaultServices[i].items||[]).map(x=>({...x}))});
    }
  }
  renderServices(currentServices);
  renderServiceCategoryManager();
});

function renderServices(services) {
  const container = document.getElementById('services-container');
  container.innerHTML = '';
  if (!services || !Array.isArray(services)) services = defaultServices;
  services.forEach((srv, srvIdx) => {
    const card = document.createElement('div');
    card.className = 'service-card';
    let listHtml = '';
    if (srv.items && srv.items.length > 0) {
      srv.items.forEach((item, itemIdx) => { 
        listHtml += '<li data-srv="' + srvIdx + '" data-item="' + itemIdx + '"><span>' + item.name + '</span><b class="service-list-price">' + (item.price || '') + '</b></li>'; 
      });
    } else {
      listHtml = '<li>No items available</li>';
    }
    card.innerHTML = '<div class="service-icon">' + (srv.icon || '') + '</div><h3>' + (srv.title || '') + '</h3><ul class="service-list">' + listHtml + '</ul>';
    container.appendChild(card);
  });
}

document.getElementById('services-container').addEventListener('click', function(e) {
  const li = e.target.closest ? e.target.closest('.service-list li[data-srv][data-item]') : null;
  if (!li || !this.contains(li)) return;
  e.preventDefault();
  e.stopPropagation();
  const srvIdx = Number(li.dataset.srv);
  const itemIdx = Number(li.dataset.item);
  if (Number.isInteger(srvIdx) && Number.isInteger(itemIdx)) {
    openServiceModal(srvIdx, itemIdx);
  }
});


function getDefaultServicePrice(name) {
  const prices = {
    "Thumbnail Design":"₹299+",
    "Logo Design":"₹499+",
    "Social Media Design":"₹399+",
    "Branding":"₹999+",
    "Color Correction":"₹299+",
    "Photo Manipulation":"₹499+",
    "Wedding Editing":"₹699+",
    "Background editing":"₹399+",
    "Instagram Reels":"₹499+",
    "YouTube Videos":"₹999+",
    "Shorts":"₹399+",
    "Cinematic Videos":"₹1499+",
    "Wedding Shoot":"₹4999+",
    "Pre-Wedding Videos":"₹2999+",
    "Event Photography":"₹1999+"
  };
  return prices[name] || "₹499+";
}
function getDefaultMediaPrice(name, index) {
  const base = {
    "Thumbnail Design":["₹299+","₹399+","₹499+","₹599+"],
    "Logo Design":["₹499+","₹699+","₹899+","₹999+"],
    "Social Media Design":["₹399+","₹499+","₹599+","₹799+"],
    "Branding":["₹999+","₹1299+","₹1499+","₹1999+"],
    "Color Correction":["₹299+","₹399+","₹499+","₹599+"],
    "Photo Manipulation":["₹499+","₹599+","₹699+","₹799+"],
    "Wedding Editing":["₹699+","₹899+","₹1099+","₹1299+"],
    "Background editing":["₹399+","₹499+","₹599+","₹699+"],
    "Instagram Reels":["₹499+","₹699+","₹899+","₹1099+"],
    "YouTube Videos":["₹999+","₹1299+","₹1599+","₹1999+"],
    "Shorts":["₹399+","₹499+","₹599+","₹699+"],
    "Cinematic Videos":["₹1499+","₹1999+","₹2499+","₹2999+"],
    "Wedding Shoot":["₹4999+","₹6999+","₹8999+","₹11999+"],
    "Pre-Wedding Videos":["₹2999+","₹3999+","₹4999+","₹6999+"],
    "Event Photography":["₹1999+","₹2999+","₹3999+","₹4999+"]
  };
  return (base[name] && base[name][index]) || getDefaultServicePrice(name);
}
function getMediaPrice(media, item, index) {
  const own = media && typeof media.price === 'string' ? media.price.trim() : (media && media.price != null ? String(media.price).trim() : '');
  if (own) return own;
  const old = item && Array.isArray(item.imagePrices) && item.imagePrices[index] ? String(item.imagePrices[index]).trim() : '';
  if (old) return old;
  return getDefaultMediaPrice(item && item.name ? item.name : '', index);
}

function openServiceModal(srvIdx, itemIdx) {
  if (!currentServices || !currentServices[srvIdx] || !currentServices[srvIdx].items || !currentServices[srvIdx].items[itemIdx]) {
    alert('Service details not available!');
    return;
  }
  const item = currentServices[srvIdx].items[itemIdx];
  document.getElementById('serviceModalTitle').textContent = item.name || 'Service Details';
  const gallery = document.getElementById('serviceModalGallery');
  gallery.innerHTML = '';
  const banner = document.getElementById('monthlyPackageBanner');
  
  const mediaItems = Array.isArray(item.media) ? item.media : [
    ...(item.images || []).map(src => ({type:'image', src})),
    ...(item.videos || []).map(src => ({type:'video', src}))
  ];
  if (mediaItems.length > 0) {
    mediaItems.forEach(media => {
      const src = media.src || '';
      const isVideo = media.type === 'video' || src.startsWith('data:video/') || /\.(mp4|webm|ogg|mov)(\?|$)/i.test(src);
      let mediaHtml = '';
      const mediaType = media.type || '';
      if (mediaType === 'youtube' || /youtu\.be\/|youtube\.com\/(watch|shorts|embed)/i.test(src)) {
        mediaHtml = '<iframe class="service-media-frame" src="' + youtubeEmbedUrl(src) + '" title="YouTube video" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowfullscreen></iframe>';
      } else if (mediaType === 'instagram' || /instagram\.com\//i.test(src)) {
        mediaHtml = '<div class="service-external-media"><strong>Instagram Media</strong><span style="color:var(--muted);font-size:.85rem;text-align:center;">Open this post/reel directly on Instagram</span><a href="' + src + '" target="_blank" rel="noopener">Open Instagram</a></div>';
      } else if (isVideo) {
        mediaHtml = '<video src="' + src + '" controls playsinline preload="metadata" style="width:100%;max-height:520px;border-radius:12px;display:block;background:#050507;"></video>';
      } else if (mediaType === 'url' && src && !/\.(jpg|jpeg|png|gif|webp|avif|svg)(\?|$)/i.test(src)) {
        mediaHtml = '<div class="service-external-media"><strong>External Media</strong><a href="' + src + '" target="_blank" rel="noopener">Open Media</a></div>';
      } else {
        mediaHtml = '<img src="' + src + '" alt="' + (item.name || 'Service') + '" loading="lazy" onerror="this.style.display=\'none\'">';
      }
      gallery.innerHTML += '<div class="service-image-block">' +
        mediaHtml +
        '<div class="service-image-contact">' +
          '<a href="https://wa.me/918263947715?text=' + encodeURIComponent('Hi! I am interested in ' + (item.name || 'your service') + '. Please provide more details.') + '" target="_blank" class="wa"><svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor"><path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2 22l5.25-1.38c1.45.79 3.08 1.21 4.79 1.21 5.46 0 9.91-4.45 9.91-9.91C21.95 6.45 17.5 2 12.04 2z"/></svg>WhatsApp</a>' +
          '<a href="https://www.instagram.com/omkar_graphics_photography/" target="_blank" class="ig"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="2" width="20" height="20" rx="5"/><path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z"/></svg>Instagram</a>' +
        '</div>' +
        '<div class="service-design-price service-design-price-below">' + getMediaPrice(media, item, mediaItems.indexOf(media)) + ' <span>Price</span></div>' +
        '<p class="service-image-desc">' + (item.desc || 'High quality professional work.') + '</p>' +
      '</div>';
    });
    banner.style.display = mediaItems.length >= 4 ? 'block' : 'none';
  } else {
    gallery.innerHTML = '<p style="color:var(--muted);grid-column:1/-1;text-align:center">No images or videos available. Contact us for samples!</p>';
    banner.style.display = 'none';
  }
  document.getElementById('serviceModal').classList.add('open');
  document.body.style.overflow = 'hidden';
}

document.getElementById('serviceModalClose').addEventListener('click', () => { 
  document.getElementById('serviceModal').classList.remove('open'); 
  document.body.style.overflow = ''; 
});
document.getElementById('serviceModal').addEventListener('click', e => { 
  if (e.target.id === 'serviceModal') { 
    document.getElementById('serviceModal').classList.remove('open'); 
    document.body.style.overflow = ''; 
  } 
});

db.ref('website/colors').once('value').then(s => { if (!s.exists()) db.ref('website/colors').set(defaultColors); });
db.ref('website/services').once('value').then(s => { if (!s.exists()) db.ref('website/services').set(defaultServices); });
db.ref('website/pricing').once('value').then(s => { if (!s.exists()) db.ref('website/pricing').set(defaultPricing); });

renderServices(defaultServices);
renderPricing(defaultPricing);

