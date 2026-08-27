/* OMKAR GRAPHICS — Flask + SQLite data layer. Firebase is completely removed. */
class SQLiteSnapshot {
  constructor(value){ this._value=value; }
  val(){ return this._value; }
  exists(){ return this._value !== null && this._value !== undefined; }
}
class SQLiteRef {
  constructor(path){ this.path=String(path||'').replace(/^\/+|\/+$/g,''); }
  _url(suffix=''){
    const clean = encodeURIComponent(this.path).replace(/%2F/g,'/');
    return '/api/data/' + clean + suffix;
  }
  async _request(method,url,body){
    const opts={method,headers:{'Accept':'application/json','Content-Type':'application/json'},credentials:'same-origin',cache:'no-store'};
    if(body!==undefined) opts.body=JSON.stringify(body);
    const r=await fetch(url,opts);
    const type=(r.headers.get('content-type')||'').toLowerCase();
    const text=await r.text();
    let d={};
    if(text){
      try { d=JSON.parse(text); }
      catch(e){
        const hint = text.trim().startsWith('<!doctype') || text.trim().startsWith('<html')
          ? 'Server returned an HTML page instead of JSON. Restart the Flask app and make sure this project is the one running on port 5000.'
          : text.slice(0,180);
        const err=new Error(hint); err.code='api/invalid-response'; err.status=r.status; throw err;
      }
    }
    if(!r.ok) { const e=new Error(d.error||('Request failed: '+r.status)); e.code='api/error'; e.status=r.status; throw e; }
    return d;
  }
  async once(){ const d=await this._request('GET',this._url()); return new SQLiteSnapshot(d.value); }
  on(event,cb){
    let dead=false;
    const tick=async()=>{ try{ const s=await this.once(); if(!dead) cb(s); }catch(e){ if(!dead) console.warn('SQLite listener:',e.message); } };
    tick(); const id=setInterval(tick,2000); return ()=>{dead=true;clearInterval(id)};
  }
  async set(value){ return this._request('PUT',this._url(),value); }
  async update(value){ return this._request('PATCH',this._url(),value); }
  async remove(){ return this._request('DELETE',this._url()); }
  async push(value){ return this._request('POST',this._url('/push'),value); }
}
const db = { ref(path){ return new SQLiteRef(path); } };
const auth = {
  currentUser:null,
  _listeners:[],
  async _jsonRequest(url, options={}){
    const opts={...options,headers:{'Accept':'application/json','Content-Type':'application/json',...(options.headers||{})},credentials:'same-origin',cache:'no-store'};
    const r=await fetch(url,opts);
    const text=await r.text();
    let d={};
    try { d=text ? JSON.parse(text) : {}; }
    catch(e){
      const msg=text.trim().startsWith('<!doctype') || text.trim().startsWith('<html')
        ? 'Flask API returned an HTML page. Restart the Flask app and run this exact project.'
        : 'Server returned an invalid response.';
      const err=new Error(msg); err.code='api/invalid-response'; err.status=r.status; throw err;
    }
    if(!r.ok){ const e=new Error(d.error||'Request failed.'); e.code=d.code||'api/error'; e.status=r.status; throw e; }
    return d;
  },
  async _refresh(){
    try{ const d=await this._jsonRequest('/api/auth/me',{method:'GET'}); this.currentUser=d.user||null; this._listeners.forEach(fn=>fn(this.currentUser)); }
    catch(e){ console.warn('Auth refresh:',e.message); this.currentUser=null; this._listeners.forEach(fn=>fn(null)); }
  },
  onAuthStateChanged(fn){ this._listeners.push(fn); this._refresh(); return ()=>{this._listeners=this._listeners.filter(x=>x!==fn)}; },
  async signInWithEmailAndPassword(email,password){
    const d=await this._jsonRequest('/api/auth/login',{method:'POST',body:JSON.stringify({email,password})});
    this.currentUser=d.user; this._listeners.forEach(fn=>fn(this.currentUser)); return {user:d.user};
  },
  async createUserWithEmailAndPassword(email,password){
    const d=await this._jsonRequest('/api/auth/signup',{method:'POST',body:JSON.stringify({email,password})});
    this.currentUser=d.user; this._listeners.forEach(fn=>fn(this.currentUser)); return {user:d.user};
  },
  async signOut(){ await this._jsonRequest('/api/auth/logout',{method:'POST',body:JSON.stringify({})}); this.currentUser=null; this._listeners.forEach(fn=>fn(null)); }
};

const defaultServices = [
  {title:"GRAPHICS DESIGN",icon:'<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#1687FF" stroke-width="2"><path d="M12 19l7-7 3 3-7 7-3-3z"/><path d="M18 13l-1.5-7.5L2 2l3.5 14.5L13 18l5-5z"/><circle cx="11" cy="11" r="2"/></svg>',items:[
    {name:"Thumbnail Design",desc:"Eye-catching posters for events and promotions.",price:"₹299+",images:["https://images.unsplash.com/photo-1626785774573-4b9b6e0d0e1f?auto=format&fit=crop&w=400&q=80","https://images.unsplash.com/photo-1561070791-2526d30994b8?auto=format&fit=crop&w=400&q=80","https://images.unsplash.com/photo-1518770660439-4636190af475?auto=format&fit=crop&w=400&q=80","https://images.unsplash.com/photo-1611162617474-5b21e879e113?auto=format&fit=crop&w=400&q=80"]},
    {name:"Logo Design",desc:"Scroll-stopping YouTube thumbnails.",price:"₹499+",images:["https://images.unsplash.com/photo-1611162617474-5b21e879e113?auto=format&fit=crop&w=400&q=80","https://images.unsplash.com/photo-1598899134739-24c46f58b8c0?auto=format&fit=crop&w=400&q=80","https://images.unsplash.com/photo-1535293204918-6d69a0f2cd8b?auto=format&fit=crop&w=400&q=80","https://images.unsplash.com/photo-1574717024653-61fd2cf4d44d?auto=format&fit=crop&w=400&q=80"]},
    {name:"Social Media Design",desc:"Unique brand identities.",price:"₹399+",images:["https://images.unsplash.com/photo-1626785774625-ddcddc3445e9?auto=format&fit=crop&w=400&q=80","https://images.unsplash.com/photo-1572044162444-ad60f128bdea?auto=format&fit=crop&w=400&q=80","https://images.unsplash.com/photo-1607082348824-0a96f2a4b9da?auto=format&fit=crop&w=400&q=80","https://images.unsplash.com/photo-1561070791-2526d30994b8?auto=format&fit=crop&w=400&q=80"]},
    {name:"Branding",desc:"Engaging posts for your socials.",price:"₹999+",images:["https://images.unsplash.com/photo-1611162616475-46b635cb6898?auto=format&fit=crop&w=400&q=80","https://images.unsplash.com/photo-1626785774625-ddcddc3445e9?auto=format&fit=crop&w=400&q=80","https://images.unsplash.com/photo-1611604548018-d56bbd85d681?auto=format&fit=crop&w=400&q=80","https://images.unsplash.com/photo-1561070791-2526d30994b8?auto=format&fit=crop&w=400&q=80"]}
  ]},
  {title:"PHOTO EDITING",icon:'<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#1687FF" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="M21 15l-5-5L5 21"/></svg>',items:[
    {name:"Color Correction",desc:"Perfect skin, perfect lighting.",price:"₹299+",images:["https://images.unsplash.com/photo-1542038784456-1ea8e935640e?auto=format&fit=crop&w=400&q=80","https://images.unsplash.com/photo-1518770660439-4636190af475?auto=format&fit=crop&w=400&q=80","https://images.unsplash.com/photo-1583939003579-730e3918a45a?auto=format&fit=crop&w=400&q=80","https://images.unsplash.com/photo-1574717024653-61fd2cf4d44d?auto=format&fit=crop&w=400&q=80"]},
    {name:"Photo Manipulation",desc:"Clean cutouts for your products.",price:"₹499+",images:["https://images.unsplash.com/photo-1518770660439-4636190af475?auto=format&fit=crop&w=400&q=80","https://images.unsplash.com/photo-1542038784456-1ea8e935640e?auto=format&fit=crop&w=400&q=80","https://images.unsplash.com/photo-1611162617474-5b21e879e113?auto=format&fit=crop&w=400&q=80","https://images.unsplash.com/photo-1572044162444-ad60f128bdea?auto=format&fit=crop&w=400&q=80"]},
    {name:"Wedding Editing",desc:"Cinematic color grading.",price:"₹699+",images:["https://images.unsplash.com/photo-1502691876148-a84978e59af8?auto=format&fit=crop&w=400&q=80","https://images.unsplash.com/photo-1518770660439-4636190af475?auto=format&fit=crop&w=400&q=80","https://images.unsplash.com/photo-1542038784456-1ea8e935640e?auto=format&fit=crop&w=400&q=80","https://images.unsplash.com/photo-1574717024653-61fd2cf4d44d?auto=format&fit=crop&w=400&q=80"]},
    {name:"Background editing",desc:"Creative and surreal photo art.",price:"₹399+",images:["https://images.unsplash.com/photo-1583939003579-730e3918a45a?auto=format&fit=crop&w=400&q=80","https://images.unsplash.com/photo-1542038784456-1ea8e935640e?auto=format&fit=crop&w=400&q=80","https://images.unsplash.com/photo-1502691876148-a84978e59af8?auto=format&fit=crop&w=400&q=80","https://images.unsplash.com/photo-1574717024653-61fd2cf4d44d?auto=format&fit=crop&w=400&q=80"]}
  ]},
  {title:"VIDEO EDITING",icon:'<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#1687FF" stroke-width="2"><polygon points="23 7 16 12 23 17 23 7"/><rect x="1" y="5" width="15" height="14" rx="2"/></svg>',items:[
    {name:"Instagram Reels",desc:"Viral reels for your profile.",price:"₹499+",images:["https://images.unsplash.com/photo-1611162616301-c69b3fa7fbe0?auto=format&fit=crop&w=400&q=80","https://images.unsplash.com/photo-1574717024653-61fd2cf4d44d?auto=format&fit=crop&w=400&q=80","https://images.unsplash.com/photo-1598899134739-24c46f58b8c0?auto=format&fit=crop&w=400&q=80","https://images.unsplash.com/photo-1535293204918-6d69a0f2cd8b?auto=format&fit=crop&w=400&q=80"]},
    {name:"YouTube Videos",desc:"Engaging content for your channel.",price:"₹999+",images:["https://images.unsplash.com/photo-1574717024653-61fd2cf4d44d?auto=format&fit=crop&w=400&q=80","https://images.unsplash.com/photo-1611162616301-c69b3fa7fbe0?auto=format&fit=crop&w=400&q=80","https://images.unsplash.com/photo-1598899134739-24c46f58b8c0?auto=format&fit=crop&w=400&q=80","https://images.unsplash.com/photo-1535293204918-6d69a0f2cd8b?auto=format&fit=crop&w=400&q=80"]},
    {name:"Shorts",desc:"Fast-paced shorts editing.",price:"₹399+",images:["https://images.unsplash.com/photo-1611162617474-5b21e879e113?auto=format&fit=crop&w=400&q=80","https://images.unsplash.com/photo-1574717024653-61fd2cf4d44d?auto=format&fit=crop&w=400&q=80","https://images.unsplash.com/photo-1611162616301-c69b3fa7fbe0?auto=format&fit=crop&w=400&q=80","https://images.unsplash.com/photo-1598899134739-24c46f58b8c0?auto=format&fit=crop&w=400&q=80"]},
    {name:"Cinematic Videos",desc:"Movie-like color and sound.",price:"₹1499+",images:["https://images.unsplash.com/photo-1574717024653-61fd2cf4d44d?auto=format&fit=crop&w=400&q=80","https://images.unsplash.com/photo-1611162616301-c69b3fa7fbe0?auto=format&fit=crop&w=400&q=80","https://images.unsplash.com/photo-1611162617474-5b21e879e113?auto=format&fit=crop&w=400&q=80","https://images.unsplash.com/photo-1572044162444-ad60f128bdea?auto=format&fit=crop&w=400&q=80"]}
  ]},
  {title:"WEDDING DESIGN",icon:'<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#1687FF" stroke-width="2"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>',items:[
    {name:"Wedding Shoot",desc:"Digital and print invitations.",price:"₹4999+",images:["https://images.unsplash.com/photo-1583939003579-730e3918a45a?auto=format&fit=crop&w=400&q=80","https://images.unsplash.com/photo-1518770660439-4636190af475?auto=format&fit=crop&w=400&q=80","https://images.unsplash.com/photo-1542038784456-1ea8e935640e?auto=format&fit=crop&w=400&q=80","https://images.unsplash.com/photo-1611162617474-5b21e879e113?auto=format&fit=crop&w=400&q=80"]},
    {name:"Pre-Wedding Videos",desc:"Beautifully designed photo albums.",price:"₹2999+",images:["https://images.unsplash.com/photo-1583939003579-730e3918a45a?auto=format&fit=crop&w=400&q=80","https://images.unsplash.com/photo-1518770660439-4636190af475?auto=format&fit=crop&w=400&q=80","https://images.unsplash.com/photo-1542038784456-1ea8e935640e?auto=format&fit=crop&w=400&q=80","https://images.unsplash.com/photo-1574717024653-61fd2cf4d44d?auto=format&fit=crop&w=400&q=80"]},
    {name:"Event Photography",desc:"Romantic pre-wedding films.",price:"₹1999+",images:["https://images.unsplash.com/photo-1574717024653-61fd2cf4d44d?auto=format&fit=crop&w=400&q=80","https://images.unsplash.com/photo-1583939003579-730e3918a45a?auto=format&fit=crop&w=400&q=80","https://images.unsplash.com/photo-1611162616301-c69b3fa7fbe0?auto=format&fit=crop&w=400&q=80","https://images.unsplash.com/photo-1598899134739-24c46f58b8c0?auto=format&fit=crop&w=400&q=80"]}
  ]}
];

const defaultReviews = [
  {name:"Rahul Sharma", role:"YouTuber", rating:5, text:"Professional work and amazing editing quality. The thumbnails and posters exceeded my expectations!"},
  {name:"Priya Patel", role:"Bride", rating:5, text:"Incredible photo editing work! My wedding photos look absolutely stunning. Highly recommended!"},
  {name:"Amit Kumar", role:"Creator", rating:5, text:"The video editing was cinematic and professional. My YouTube channel grew significantly after!"},
  {name:"Sneha Reddy", role:"Business Owner", rating:5, text:"Best graphics designer I've worked with. Fast delivery and creative designs every single time!"}
];
const defaultColors = [
  {name:"Ocean Blue",primary:"#1687FF",accent:"#4D5FFF",hidden:false},
  {name:"Royal Purple",primary:"#7B3CFF",accent:"#A855F7",hidden:false},
  {name:"Crimson Red",primary:"#FF4466",accent:"#C41E3A",hidden:false},
  {name:"Sunset Orange",primary:"#FF7A18",accent:"#FFB800",hidden:false}
];
const defaultPricing = [
  { title: "DESIGN", price: "₹299+", features: "Poster,Thumbnail,Social Post", popular: false },
  { title: "PHOTO EDIT", price: "₹199+", features: "Retouch,Background,Creative Edit", popular: true },
  { title: "VIDEO EDIT", price: "₹499+", features: "Reels,Shorts,YouTube Video", popular: false }
];

let currentColors = defaultColors;
let currentServices = defaultServices;
let activeColorIdx = 0;
let currentUserData = null;

window.addEventListener('load', () => { setTimeout(() => { document.getElementById('loader').classList.add('hidden'); }, 800); });

