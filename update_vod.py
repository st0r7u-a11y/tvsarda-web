#!/usr/bin/env python3
"""
Aggiorna automaticamente vod.json (Videolina TG e Catalan TV) e,
se trova nuovi URL Dailymotion live, aggiorna anche channels.json.
Include log [DEBUG] per Videolina TG per diagnosticare eventuali 0 risultati.
"""

from __future__ import annotations

import datetime as dt
import html
import json
import re
import sys
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET

UA = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
    "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36"
)

BLOCKED_IFRAME_DOMAINS = (
    "googletagmanager.com",
    "google-analytics.com",
    "doubleclick.net",
    "googlesyndication.com",
    "googleadservices.com",
    "facebook.com/plugins",
    "cookiebot.com",
    "iubenda.com",
    "consent.",
    "recaptcha",
)

VIDEOLINA_SKIP_SLUGS = (
    "/tg/edizioni",
    "/tg/servizi",
    "/tg/anteprime",
    "/video/cronaca",
    "/video/cultura",
    "/video/spettacolo",
    "/video/cabaret",
    "/video/ambiente",
    "/video/enogastronomia",
    "/video/tradizione",
    "/video/salute",
    "/video/musica",
    "/video/musicasarda",
    "/video/sport",
)


def fetch_text(url: str, referer: str = "", timeout: int = 12) -> str:
    req = urllib.request.Request(url, headers={
        "User-Agent": UA,
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "it-IT,it;q=0.9,en;q=0.8",
        **({"Referer": referer} if referer else {}),
    })
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        raw = resp.read()
        charset = resp.headers.get_content_charset() or "utf-8"
        return raw.decode(charset, errors="replace")


def clean_text(raw: str) -> str:
    txt = html.unescape(re.sub(r"<[^>]+>", " ", raw or ""))
    return re.sub(r"\s+", " ", txt).strip()


def is_blocked_iframe(url: str) -> bool:
    low = (url or "").lower()
    return any(dom in low for dom in BLOCKED_IFRAME_DOMAINS)


def extract_media_from_html(page_html: str, base_url: str) -> tuple[str, str]:
    """Restituisce (mediaUrl, embedUrl) ignorando iframe di tracciamento."""
    if not page_html:
        return "", ""

    media_url = ""
    embed_url = ""

    # 1. Cerca .m3u8 o .mp4 diretti
    m_hls = re.search(r'https?://[^\s"\'<>\\]+\.m3u8(?:\?[^\s"\'<>\\]*)?', page_html, re.I)
    if m_hls:
        media_url = html.unescape(m_hls.group(0).replace("\\/", "/"))
    else:
        m_mp4 = re.search(r'https?://[^\s"\'<>\\]+\.mp4(?:\?[^\s"\'<>\\]*)?', page_html, re.I)
        if m_mp4:
            cand = html.unescape(m_mp4.group(0).replace("\\/", "/"))
            if "poster" not in cand.lower() and "thumb" not in cand.lower():
                media_url = cand

    # 2. Embed Dailymotion / YouTube / Vimeo
    dm_geo = re.search(
        r'https://geo\.dailymotion\.com/player/[a-zA-Z0-9]+\.html\?[^\s"\'<>]+',
        page_html,
        re.I,
    )
    if dm_geo:
        u = html.unescape(dm_geo.group(0))
        embed_url = u if "autoplay=" in u else (f"{u}&autoplay=1" if "?" in u else f"{u}?autoplay=1")
    else:
        dm_vid = re.search(r'dailymotion\.com/(?:embed/)?video/([a-zA-Z0-9]+)', page_html, re.I)
        if dm_vid:
            embed_url = f"https://www.dailymotion.com/embed/video/{dm_vid.group(1)}?autoplay=1"

    if not embed_url:
        yt = re.search(
            r'(?:youtube\.com/(?:embed/|watch\?v=)|youtu\.be/)([a-zA-Z0-9_-]{11})',
            page_html,
            re.I,
        )
        if yt:
            embed_url = (
                f"https://www.youtube.com/embed/{yt.group(1)}"
                "?autoplay=1&playsinline=1&rel=0&cc_load_policy=0&iv_load_policy=3"
            )

    if not embed_url:
        vm = re.search(r'(?:player\.)?vimeo\.com/(?:video/)?(\d{6,12})', page_html, re.I)
        if vm:
            embed_url = f"https://player.vimeo.com/video/{vm.group(1)}?autoplay=1&playsinline=1"

    # 3. Fallback iframe generico (filtrando tracker/banner)
    if not embed_url and not media_url:
        for src_raw in re.findall(r'<iframe[^>]+src=["\']([^"\']+)["\']', page_html, re.I):
            src = html.unescape(src_raw.strip())
            full = urllib.parse.urljoin(base_url, src)
            if full.startswith("https://") and not is_blocked_iframe(full):
                embed_url = full
                break

    return media_url, embed_url


def is_videolina_episode_url(full_url: str) -> bool:
    parsed = urllib.parse.urlparse(full_url)
    path = parsed.path.rstrip("/").lower()
    if any(path == skip for skip in VIDEOLINA_SKIP_SLUGS):
        return False
    if re.search(r'/\d{4,}|\b\d{1,2}[-_/]\d{1,2}[-_/]\d{2,4}\b|edizione|tg-del', path):
        return True
    parts = [p for p in path.split("/") if p]
    return len(parts) >= 3 and parts[0] in ("tg", "video")


def fetch_videolina_tg(limit: int = 12) -> list[dict]:
    list_url = "https://www.videolina.it/tg/edizioni"
    items: list[dict] = []
    seen: set[str] = set()
    try:
        page = fetch_text(list_url, referer="https://www.videolina.it/")
    except Exception as exc:
        print(f"[WARN] Videolina TG list error: {exc}", file=sys.stderr)
        return items

    pattern = re.compile(
        r'<a[^>]+href=["\']([^"\']*(?:/tg/|/video/)[^"\']*)["\'][^>]*>(.*?)</a>',
        re.I | re.S,
    )
    matches = pattern.findall(page)
    print(f"[DEBUG] Videolina HTML bytes={len(page)}, raw links={len(matches)}")
    for href, inner in matches[:25]:
        print(f"[DEBUG] {href} -> {clean_text(inner)[:60]}")

    for href, inner in matches:
        full_url = urllib.parse.urljoin(list_url, html.unescape(href.strip()))
        norm = full_url.rstrip("/")
        if norm in seen or any(x in full_url.lower() for x in ("#", "mailto:", "javascript:")):
            continue
        if not is_videolina_episode_url(full_url):
            continue
        title = clean_text(inner)
        if len(title) < 6:
            continue
        seen.add(norm)
        date_match = re.search(r'\b(\d{1,2}[/-]\d{1,2}[/-]\d{2,4})\b', title)
        items.append({
            "title": title[:140],
            "date": date_match.group(1) if date_match else "",
            "pageUrl": full_url,
            "mediaUrl": "",
            "embedUrl": "",
        })
        if len(items) >= limit:
            break

    for item in items:
        try:
            ep_html = fetch_text(item["pageUrl"], referer=list_url, timeout=10)
            media_url, embed_url = extract_media_from_html(ep_html, item["pageUrl"])
            item["mediaUrl"] = media_url
            item["embedUrl"] = embed_url
        except Exception as exc:
            print(f"[WARN] Videolina ep error ({item['pageUrl']}): {exc}", file=sys.stderr)

    return items


def fetch_catalan_tv(limit: int = 12) -> list[dict]:
    feed_url = "https://www.catalantv.it/category/tg-del-giorno/feed/"
    archive_url = "https://www.catalantv.it/category/tg-del-giorno/"
    items: list[dict] = []

    try:
        xml_txt = fetch_text(feed_url, referer="https://www.catalantv.it/")
        root = ET.fromstring(xml_txt)
        for node in root.findall(".//item"):
            title = clean_text(node.findtext("title") or "")
            link = (node.findtext("link") or "").strip()
            pub_date = (node.findtext("pubDate") or "").strip()
            content = (
                node.findtext("{http://purl.org/rss/1.0/modules/content/}encoded")
                or node.findtext("description")
                or ""
            )
            if not link.startswith("http"):
                continue
            date_short = pub_date[:16].strip() if pub_date else ""
            media_url, embed_url = extract_media_from_html(content, link)
            items.append({
                "title": title[:140] or "TG del giorno — Catalan TV",
                "date": date_short,
                "pageUrl": link,
                "mediaUrl": media_url,
                "embedUrl": embed_url,
            })
            if len(items) >= limit:
                break
    except Exception as exc:
        print(f"[WARN] Catalan TV RSS error: {exc}", file=sys.stderr)

    for item in items:
        if item["mediaUrl"] or item["embedUrl"]:
            continue
        try:
            ep_html = fetch_text(item["pageUrl"], referer=archive_url, timeout=10)
            media_url, embed_url = extract_media_from_html(ep_html, item["pageUrl"])
            item["mediaUrl"] = media_url
            item["embedUrl"] = embed_url
        except Exception as exc:
            print(f"[WARN] Catalan ep error ({item['pageUrl']}): {exc}", file=sys.stderr)

    return items


def refresh_live_channels(channels_path: str = "channels.json") -> bool:
    try:
        with open(channels_path, "r", encoding="utf-8") as f:
            data = json.load(f)
    except Exception as exc:
        print(f"[WARN] Cannot read {channels_path}: {exc}", file=sys.stderr)
        return False

    changed = False
    for ch in data.get("live", []):
        if ch.get("type") != "iframe" or not ch.get("pageUrl"):
            continue
        try:
            page_html = fetch_text(ch["pageUrl"], referer=ch["pageUrl"], timeout=10)
            _, embed_url = extract_media_from_html(page_html, ch["pageUrl"])
            if embed_url and "dailymotion.com" in embed_url and embed_url != ch.get("url"):
                ch["url"] = embed_url
                changed = True
                print(f"[INFO] Updated live URL for {ch['id']} -> {embed_url}")
        except Exception as exc:
            print(f"[WARN] Live check failed for {ch.get('id')}: {exc}", file=sys.stderr)

    if changed:
        data["updatedAt"] = dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%d")
        with open(channels_path, "w", encoding="utf-8") as f:
            json.dump(data, f, ensure_ascii=False, indent=2)
    return changed


def main() -> int:
    now_label = dt.datetime.now(dt.timezone.utc).strftime("%d/%m/%Y %H:%M UTC")
    videolina_items = fetch_videolina_tg()
    catalan_items = fetch_catalan_tv()

    vod_out = {
        "updatedAt": now_label,
        "sources": {
            "videolina-tg": {
                "name": "Videolina TG",
                "pageUrl": "https://www.videolina.it/tg/edizioni",
                "items": videolina_items,
            },
            "catalan-tv": {
                "name": "Catalan TV",
                "pageUrl": "https://www.catalantv.it/category/tg-del-giorno/",
                "items": catalan_items,
            },
        },
    }

    with open("vod.json", "w", encoding="utf-8") as f:
        json.dump(vod_out, f, ensure_ascii=False, indent=2)

    print(f"[INFO] vod.json updated: videolina-tg={len(videolina_items)}, catalan-tv={len(catalan_items)}")
    refresh_live_channels("channels.json")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
