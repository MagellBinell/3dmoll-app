"""Nachgebaute GitHub-API für die Klicktests und die Vorschau: beantwortet genau die Anfragen, die die App stellt.

Kein echter Zugriff. Die Dateien des Zweigs ``main`` und des Zweigs ``lage`` liegen als dict (Pfad -> Text) im Speicher.
"""
import base64, functools, hashlib, http.server, json, re, threading
from urllib.parse import unquote, urlparse, parse_qs


def sha(text):
    return hashlib.sha1(text.encode("utf-8")).hexdigest()


def b64(text):
    return base64.b64encode(text.encode("utf-8")).decode()


class Nachbau:
    def __init__(self, dateien, issues, lage=None, commits=None, geschlossene=None, schluessel="test-token"):
        self.dateien = dict(dateien)            # Zweig main
        self.lage = None if lage is None else dict(lage)   # Zweig lage; None = Zweig gibt es nicht
        self.issues = list(issues)
        self.commits = list(commits or [])
        self.geschlossene = list(geschlossene or [])
        self.schluessel = schluessel
        self.geschrieben, self.angelegt, self.geschlossen, self.geoeffnet = {}, [], [], []
        self.anfragen = []                       # (Methode, Pfad mit Abfrage)
        self.aus = False                         # True: jede Anfrage scheitert (ohne Netz)
        self.kaputt = None                       # Teil eines Pfads: solche Anfragen bekommen 500 (ein Teil des Ladens scheitert)

    def _baum(self, dateien):
        return {"truncated": False, "tree": [{"path": p, "type": "blob", "sha": sha(t), "size": len(t.encode())} for p, t in sorted(dateien.items())]}

    def route(self, r):
        url, m = r.request.url, r.request.method
        u = urlparse(url)
        pfad, frage = unquote(u.path), parse_qs(u.query)
        self.anfragen.append((m, pfad + ("?" + u.query if u.query else "")))
        if self.aus:
            return r.abort()
        if self.kaputt and self.kaputt in pfad:
            return r.fulfill(status=500, json={})
        assert u.netloc == "api.github.com", "fremde Adresse: " + url
        assert r.request.headers.get("authorization") == "Bearer " + self.schluessel, "kein Schlüssel im Kopf"
        repo = "/repos/MagellBinell/3DMOLL"
        if pfad == repo:
            return r.fulfill(json={"full_name": "MagellBinell/3DMOLL", "permissions": {"push": True}})
        if pfad == repo + "/issues" and m == "GET":
            return r.fulfill(json=self.geschlossene if frage.get("state") == ["closed"] else self.issues)
        if pfad == repo + "/issues" and m == "POST":
            b = json.loads(r.request.post_data); self.angelegt.append(b)
            return r.fulfill(json={"number": 99, "title": b["title"], "labels": [{"name": l} for l in b["labels"]], "html_url": "https://x/99",
                                   "created_at": "2026-11-10T08:00:00Z", "updated_at": "2026-11-10T08:00:00Z"})
        mm = re.fullmatch(repo + r"/issues/(\d+)", pfad)
        if mm and m == "PATCH":
            b = json.loads(r.request.post_data)
            (self.geschlossen if b.get("state") == "closed" else self.geoeffnet).append(int(mm.group(1)))
            return r.fulfill(json={})
        mm = re.fullmatch(repo + r"/git/trees/(\w+)", pfad)
        if mm and m == "GET":
            if mm.group(1) == "main":
                return r.fulfill(json=self._baum(self.dateien))
            if mm.group(1) == "lage" and self.lage is not None:
                return r.fulfill(json=self._baum(self.lage))
            return r.fulfill(status=404, json={"message": "Not Found"})
        mm = re.fullmatch(repo + r"/git/blobs/(\w+)", pfad)
        if mm and m == "GET":
            for t in list(self.dateien.values()) + list((self.lage or {}).values()):
                if sha(t) == mm.group(1):
                    return r.fulfill(json={"encoding": "base64", "content": b64(t), "sha": sha(t)})
            return r.fulfill(status=404, json={"message": "Not Found"})
        if pfad == repo + "/commits" and m == "GET":
            return r.fulfill(json=self.commits)
        mm = re.fullmatch(repo + r"/contents/(.+)", pfad)
        if mm:
            p = mm.group(1)
            if m == "GET":
                if p not in self.dateien:
                    return r.fulfill(status=404, json={})
                t = self.dateien[p]
                return r.fulfill(json={"content": b64(t), "sha": sha(t)})
            if m == "PUT":
                b = json.loads(r.request.post_data)
                if p in self.dateien:
                    assert b["sha"] == sha(self.dateien[p]), "falsche sha"
                else:
                    assert "sha" not in b, "eine neue Datei hat noch keine sha"
                assert b.get("branch") == "main", "die App schreibt nur auf main"
                self.dateien[p] = base64.b64decode(b["content"]).decode(); self.geschrieben[p] = b["message"]
                return r.fulfill(json={"content": {"sha": sha(self.dateien[p])}})
        return r.fulfill(status=500, json={"unbekannt": url})

    def zahl(self, teil, ab=0):
        """Wie viele Anfragen seit Position ``ab`` den Text ``teil`` im Pfad haben."""
        return sum(1 for _, p in self.anfragen[ab:] if teil in p)


class _Still(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


def seite_ausliefern(ordner):
    """Die App aus ``ordner`` auf einem freien Port ausliefern. Gibt (Server, Adresse von index.html) zurück."""
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(_Still, directory=str(ordner)))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv, f"http://127.0.0.1:{srv.server_address[1]}/index.html"
