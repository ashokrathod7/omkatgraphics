from flask import Flask, render_template, jsonify, request, session
from pathlib import Path
from werkzeug.security import generate_password_hash, check_password_hash
import sqlite3, os, json, uuid, time

BASE_DIR = Path(__file__).resolve().parent
INSTANCE_DIR = BASE_DIR / "instance"
DB_PATH = Path(os.environ.get("SQLITE_PATH", INSTANCE_DIR / "omkar_graphics.db"))
INSTANCE_DIR.mkdir(parents=True, exist_ok=True)
DB_PATH.parent.mkdir(parents=True, exist_ok=True)
app = Flask(__name__, instance_path=str(INSTANCE_DIR), instance_relative_config=True)
app.config["SECRET_KEY"] = os.environ.get("SECRET_KEY", "omkar-graphics-change-this-secret")
app.config["MAX_CONTENT_LENGTH"] = int(os.environ.get("MAX_UPLOAD_MB", "120")) * 1024 * 1024

ADMIN_EMAIL = os.environ.get("ADMIN_EMAIL", "birajdaromkar725@gmail.com").strip().lower()
ADMIN_PASSWORD = os.environ.get("ADMIN_PASSWORD", "OmkarAdmin@123")


def get_db():
    conn = sqlite3.connect(DB_PATH, timeout=30)
    conn.row_factory = sqlite3.Row
    return conn


def init_db():
    with get_db() as db:
        db.executescript("""
        CREATE TABLE IF NOT EXISTS messages (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            email TEXT NOT NULL,
            phone TEXT,
            service TEXT,
            message TEXT NOT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        );
        CREATE TABLE IF NOT EXISTS users (
            id TEXT PRIMARY KEY,
            email TEXT UNIQUE NOT NULL,
            password_hash TEXT NOT NULL,
            display_name TEXT,
            photo_url TEXT,
            bio TEXT,
            is_admin INTEGER DEFAULT 0,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        );
        CREATE TABLE IF NOT EXISTS site_data (
            key TEXT PRIMARY KEY,
            value TEXT NOT NULL,
            updated_at REAL NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_site_data_key ON site_data(key);
        """)
        admin = db.execute("SELECT id FROM users WHERE lower(email)=?", (ADMIN_EMAIL,)).fetchone()
        if not admin:
            db.execute(
                "INSERT INTO users(id,email,password_hash,display_name,is_admin) VALUES(?,?,?,?,1)",
                ("admin-" + uuid.uuid4().hex, ADMIN_EMAIL, generate_password_hash(ADMIN_PASSWORD), "OMKAR ADMIN")
            )
        else:
            db.execute("UPDATE users SET is_admin=1 WHERE lower(email)=?", (ADMIN_EMAIL,))

init_db()

PAGE_TEMPLATES = {k: f"{k}.html" for k in ["index","home","services","pricing","about","contact","login","profile","admin"]}

def page(name):
    return render_template(PAGE_TEMPLATES[name])

@app.get("/")
def index(): return page("index")
@app.get("/home")
def home(): return page("home")
@app.get("/services")
def services(): return page("services")
@app.get("/pricing")
def pricing(): return page("pricing")
@app.get("/about")
def about(): return page("about")
@app.get("/contact")
def contact(): return page("contact")
@app.get("/login")
def login(): return page("login")
@app.get("/profile")
def profile(): return page("profile")
@app.get("/admin")
def admin(): return page("admin")

@app.get("/api/health")
def health():
    return jsonify({"status":"ok","app":"OMKAR GRAPHICS","database":"SQLite","firebase":False})

# ---------- Authentication ----------
def user_dict(row):
    if not row: return None
    return {
        "uid": row["id"], "email": row["email"], "displayName": row["display_name"] or "",
        "photoURL": row["photo_url"] or "", "bio": row["bio"] or "", "isAdmin": bool(row["is_admin"])
    }

@app.get("/api/auth/me", strict_slashes=False)
def auth_me():
    uid = session.get("uid")
    if not uid: return jsonify({"user":None})
    with get_db() as db:
        return jsonify({"user": user_dict(db.execute("SELECT * FROM users WHERE id=?", (uid,)).fetchone())})

@app.post("/api/auth/signup", strict_slashes=False)
def auth_signup():
    data = request.get_json(silent=True) or {}
    email = str(data.get("email","")).strip().lower()
    password = str(data.get("password", ""))
    if not email or "@" not in email: return jsonify({"error":"Invalid email address."}),400
    if len(password) < 6: return jsonify({"error":"Password must be at least 6 characters."}),400
    with get_db() as db:
        if db.execute("SELECT 1 FROM users WHERE lower(email)=?", (email,)).fetchone():
            return jsonify({"error":"This email is already registered. Please Login."}),409
        uid = uuid.uuid4().hex
        db.execute("INSERT INTO users(id,email,password_hash,display_name) VALUES(?,?,?,?)",
                   (uid,email,generate_password_hash(password),email.split("@")[0]))
        session["uid"] = uid
        row = db.execute("SELECT * FROM users WHERE id=?", (uid,)).fetchone()
    return jsonify({"user":user_dict(row)})

@app.post("/api/auth/login", strict_slashes=False)
def auth_login():
    data = request.get_json(silent=True) or {}
    email = str(data.get("email","")).strip().lower()
    password = str(data.get("password", ""))
    with get_db() as db:
        row = db.execute("SELECT * FROM users WHERE lower(email)=?", (email,)).fetchone()
    if not row or not check_password_hash(row["password_hash"], password):
        return jsonify({"error":"Incorrect email or password."}),401
    session["uid"] = row["id"]
    return jsonify({"user":user_dict(row)})

@app.post("/api/auth/logout", strict_slashes=False)
def auth_logout():
    session.clear(); return jsonify({"ok":True})

@app.get("/api/admin/credentials")
def admin_credentials_get():
    row = require_admin()
    if not row: return jsonify({"error":"Admin access required."}),403
    return jsonify({"email": row["email"]})

@app.put("/api/admin/credentials")
def admin_credentials_put():
    row = require_admin()
    if not row: return jsonify({"error":"Admin access required."}),403
    data=request.get_json(silent=True) or {}
    current_password=str(data.get("currentPassword",""))
    new_email=str(data.get("email","")).strip().lower()
    new_password=str(data.get("password",""))
    if not check_password_hash(row["password_hash"], current_password): return jsonify({"error":"Current admin password is incorrect."}),401
    if not new_email or "@" not in new_email: return jsonify({"error":"Enter a valid admin email address."}),400
    if len(new_password)<6: return jsonify({"error":"New admin password must be at least 6 characters."}),400
    with get_db() as db:
        other=db.execute("SELECT id FROM users WHERE lower(email)=? AND id<>?",(new_email,row["id"])).fetchone()
        if other: return jsonify({"error":"That email is already used by another account."}),409
        db.execute("UPDATE users SET email=?, password_hash=?, is_admin=1 WHERE id=?",(new_email,generate_password_hash(new_password),row["id"]))
        db.commit()
        updated=db.execute("SELECT * FROM users WHERE id=?",(row["id"],)).fetchone()
    return jsonify({"ok":True,"user":user_dict(updated)})

# ---------- SQLite path store ----------
def require_login():
    uid = session.get("uid")
    if not uid: return None
    with get_db() as db:
        return db.execute("SELECT * FROM users WHERE id=?", (uid,)).fetchone()

def require_admin():
    row = require_login()
    return row if row and row["is_admin"] else None

def norm_path(path):
    return "/".join([p for p in str(path).strip("/").split("/") if p])

def decode_value(raw):
    try: return json.loads(raw)
    except Exception: return raw

def read_tree(path):
    path = norm_path(path)
    prefix = path + "/" if path else ""
    with get_db() as db:
        rows = db.execute("SELECT key,value FROM site_data WHERE key=? OR key LIKE ? ORDER BY key", (path, prefix+"%")).fetchall()
    exact = None
    tree = {}
    for r in rows:
        k = r["key"]
        if k == path:
            exact = decode_value(r["value"]); continue
        rel = k[len(prefix):]
        parts = rel.split("/")
        cur = tree
        for part in parts[:-1]: cur = cur.setdefault(part,{})
        cur[parts[-1]] = decode_value(r["value"])
    return exact if exact is not None else (tree if tree else None)

def delete_path(db, path):
    prefix = path + "/" if path else ""
    db.execute("DELETE FROM site_data WHERE key=? OR key LIKE ?", (path, prefix+"%"))

def store_value(db, path, value):
    path = norm_path(path)
    delete_path(db, path)
    if isinstance(value, dict):
        # Store the whole object as one row. This makes reads/writes atomic and preserves nested data.
        db.execute("INSERT OR REPLACE INTO site_data(key,value,updated_at) VALUES(?,?,?)", (path,json.dumps(value,separators=(",",":")),time.time()))
    else:
        db.execute("INSERT OR REPLACE INTO site_data(key,value,updated_at) VALUES(?,?,?)", (path,json.dumps(value,separators=(",",":")),time.time()))

def deep_merge(a,b):
    if not isinstance(a,dict) or not isinstance(b,dict): return b
    out = dict(a)
    for k,v in b.items(): out[k] = deep_merge(out[k],v) if k in out else v
    return out

@app.get("/api/data/<path:path>")
def api_data_get(path):
    return jsonify({"value":read_tree(path)})

@app.put("/api/data/<path:path>")
def api_data_put(path):
    if not require_login(): return jsonify({"error":"Login required."}),401
    if path.startswith("website") and not require_admin(): return jsonify({"error":"Admin access required."}),403
    data=request.get_json(silent=True)
    with get_db() as db: store_value(db,path,data); db.commit()
    return jsonify({"ok":True,"value":data})

@app.patch("/api/data/<path:path>")
def api_data_patch(path):
    if not require_login(): return jsonify({"error":"Login required."}),401
    if path.startswith("website") and not require_admin(): return jsonify({"error":"Admin access required."}),403
    patch=request.get_json(silent=True) or {}
    current=read_tree(path) or {}
    value=deep_merge(current,patch)
    with get_db() as db: store_value(db,path,value); db.commit()
    return jsonify({"ok":True,"value":value})

@app.delete("/api/data/<path:path>")
def api_data_delete(path):
    if not require_login(): return jsonify({"error":"Login required."}),401
    if path.startswith("website") and not require_admin(): return jsonify({"error":"Admin access required."}),403
    with get_db() as db: delete_path(db,norm_path(path)); db.commit()
    return jsonify({"ok":True})

@app.post("/api/data/<path:path>/push")
def api_data_push(path):
    # Contact messages are allowed for visitors; other collections require login.
    data=request.get_json(silent=True) or {}
    if norm_path(path) != "contacts" and not require_login(): return jsonify({"error":"Login required."}),401
    if norm_path(path).startswith("website") and not require_admin(): return jsonify({"error":"Admin access required."}),403
    key=uuid.uuid4().hex
    current=read_tree(path) or {}
    if not isinstance(current,dict): current={}
    current[key]=data
    with get_db() as db: store_value(db,path,current); db.commit()
    return jsonify({"ok":True,"key":key})

# Contact API retained as a clean relational table for admin messages.
@app.post("/api/messages")
def save_message():
    data=request.get_json(silent=True) or request.form
    name=str(data.get("name","")).strip(); email=str(data.get("email","")).strip(); message=str(data.get("message","")).strip()
    if not name or not email or not message: return jsonify({"ok":False,"error":"Name, email and message are required."}),400
    with get_db() as db:
        cur=db.execute("INSERT INTO messages(name,email,phone,service,message) VALUES(?,?,?,?,?)",
                       (name,email,str(data.get("phone","")).strip(),str(data.get("service","")).strip(),message)); db.commit()
        return jsonify({"ok":True,"id":cur.lastrowid})

@app.get("/api/messages")
def list_messages():
    if not require_admin(): return jsonify({"error":"Admin access required."}),403
    with get_db() as db: rows=db.execute("SELECT * FROM messages ORDER BY id DESC").fetchall()
    return jsonify([dict(r) for r in rows])

@app.get("/api/users")
def list_users():
    if not require_admin(): return jsonify({"error":"Admin access required."}),403
    with get_db() as db: rows=db.execute("SELECT id,email,display_name,photo_url,bio,is_admin,created_at FROM users ORDER BY created_at DESC").fetchall()
    return jsonify([user_dict(r) | {"createdAt":r["created_at"]} for r in rows])


@app.errorhandler(404)
def api_not_found(e):
    if request.path.startswith("/api/"):
        return jsonify({"error":"API endpoint not found: " + request.path}), 404
    return e

@app.errorhandler(405)
def api_method_not_allowed(e):
    if request.path.startswith("/api/"):
        return jsonify({"error":"Method not allowed for " + request.path}), 405
    return e

@app.errorhandler(413)
def too_large(e): return jsonify({"error":"Upload too large. Increase MAX_UPLOAD_MB if needed."}),413

if __name__ == "__main__":
    app.run(host="0.0.0.0", port=int(os.environ.get("PORT",5000)), debug=False)
