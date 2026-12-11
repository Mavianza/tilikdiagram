"""Alur browser lokal, termasuk halaman Deflate Draw.io."""

import base64
import csv
import io
import os
from pathlib import Path
import unittest
from urllib.parse import quote
import zlib

from playwright.sync_api import expect, sync_playwright


PAGE = (Path(__file__).resolve().parents[1] / "index.html").as_uri()
COMPRESSIBLE = """<mxGraphModel><root>
<mxCell id="0"/><mxCell id="1" parent="0"/>
<mxCell id="g" style="group" vertex="1" parent="1"><mxGeometry x="100" y="100" width="90" height="60" as="geometry"/></mxCell>
<object id="box-a" label="Isi grup"><mxCell vertex="1" parent="g"><mxGeometry x="10" y="10" width="40" height="40" as="geometry"/></mxCell></object>
<mxCell id="box-b" value="Kotak luar" vertex="1" parent="1"><mxGeometry x="120" y="120" width="40" height="40" as="geometry"/></mxCell>
<mxCell id="hidden" parent="0" visible="0"/>
<mxCell id="silenced" value="Tidak terlihat" vertex="1" parent="hidden"><mxGeometry x="120" y="120" width="45" height="45" as="geometry"/></mxCell>
<mxCell id="rotated" style="rotation=15;" vertex="1" parent="1"><mxGeometry x="115" y="115" width="40" height="40" as="geometry"/></mxCell>
<mxCell id="free" edge="1" parent="1"><mxGeometry relative="1" as="geometry">
<mxPoint as="sourcePoint" x="200" y="180"/><mxPoint as="targetPoint" x="280" y="180"/></mxGeometry></mxCell>
</root></mxGraphModel>"""


def encode(model):
    compressed = zlib.compressobj(wbits=-15)
    content = quote(model, safe="~!*'()-_.").encode("ascii")
    return base64.b64encode(compressed.compress(content) + compressed.flush()).decode("ascii")


class BrowserFlow(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        engine = sync_playwright().start()
        cls.addClassCleanup(engine.stop)
        cls.browser = engine.chromium.launch(
            executable_path=os.environ.get("TILIKDIAGRAM_CHROMIUM") or None, args=["--no-sandbox"],
        )
        cls.addClassCleanup(cls.browser.close)

    def setUp(self):
        context = self.browser.new_context(offline=True, viewport={"width": 1366, "height": 768}, accept_downloads=True)
        self.addCleanup(context.close)
        self.page = context.new_page()
        self.page.set_default_timeout(4500)
        self.errors, self.external = [], []
        self.page.on("pageerror", lambda e: self.errors.append(str(e)))
        self.page.on("request", lambda r: self.external.append(r.url) if r.url.startswith(("http:", "https:")) else None)
        self.page.goto(PAGE)
        expect(self.page.get_by_role("heading", name="Tinjau tata letak")).to_be_visible()

    def tearDown(self):
        self.assertEqual(self.errors, [])
        self.assertEqual(self.external, [])

    def button(self, name):
        return self.page.get_by_role("button", name=name, exact=True)

    def shot(self, name):
        folder = os.environ.get("TILIKDIAGRAM_SHOTS")
        if folder:
            self.page.screenshot(path=Path(folder) / name, quality=77, full_page=True)

    def upload(self, name, text):
        self.page.locator("#file").set_input_files({"name": name, "mimeType": "text/xml", "buffer": text.encode("utf-8")})

    def test_demo_filter_focus_export_and_clean_page(self):
        self.shot("awal.jpg")
        expect(self.button("Unduh CSV")).to_be_disabled()
        self.button("Muat contoh").focus()
        self.page.keyboard.press("Enter")
        expect(self.page.locator("#count")).to_have_text("3")
        for label in ("Kotak bertumpuk", "Segmen menembus kotak", "Ujung tanpa acuan"):
            expect(self.page.locator("#issues")).to_contain_text(label)
        canvas = self.page.locator("#canvas")
        base = canvas.evaluate("(c) => c.toDataURL()")
        self.page.locator(".finding").nth(1).click()
        expect(self.page.locator(".finding").nth(1)).to_have_attribute("aria-pressed", "true")
        self.assertNotEqual(canvas.evaluate("(c) => c.toDataURL()"), base)
        self.button("Pas layar").click()
        self.shot("hasil.jpg")
        self.page.get_by_label("Jenis", exact=True).select_option("crossing")
        expect(self.page.locator("#count")).to_have_text("1/3")
        with self.page.expect_download() as opened:
            self.button("Unduh CSV").click()
        rows = list(csv.DictReader(io.StringIO(opened.value.path().read_bytes().decode("utf-8-sig"))))
        self.assertEqual(len(rows), 1)
        self.assertEqual((rows[0]["id_pertama"], rows[0]["id_kedua"]), ("alur", "panel"))
        self.page.get_by_label("Halaman", exact=True).select_option("1")
        expect(self.page.locator("#count")).to_have_text("0")
        expect(self.page.locator("#list-empty")).to_contain_text("Tidak ada temuan")

    def test_compressed_hierarchy_and_bad_page_keep_previous_analysis(self):
        packed = encode(COMPRESSIBLE)
        self.upload("kelompok.drawio", '<mxfile><diagram name="Grup">' + packed +
                    '</diagram><diagram name="Rusak">NO-DEFLATE</diagram></mxfile>')
        expect(self.page.locator("#filename")).to_have_text("kelompok.drawio")
        expect(self.page.locator("#count")).to_have_text("1")
        expect(self.page.locator("#issues")).to_contain_text("Isi grup · Kotak luar")
        expect(self.page.locator("#issues")).to_contain_text("30 × 30")
        expect(self.page.locator("#unsupported")).to_contain_text("1 elemen")
        self.page.get_by_label("Halaman", exact=True).select_option("1")
        expect(self.page.get_by_role("status")).to_contain_text("Halaman terkompresi rusak")
        expect(self.page.get_by_label("Halaman", exact=True)).to_have_value("0")
        expect(self.page.locator("#count")).to_have_text("1")
        self.shot("gagal.jpg")
        self.upload("tak-valid.xml", '<!DOCTYPE x [ <!ENTITY d "x"> ]><mxGraphModel><root/></mxGraphModel>')
        expect(self.page.get_by_role("status")).to_contain_text("Deklarasi DTD")
        expect(self.page.locator("#filename")).to_have_text("kelompok.drawio")
        expect(self.page.locator("#count")).to_have_text("1")

    def test_mobile_and_a_direct_xml_model(self):
        self.page.set_viewport_size({"width": 390, "height": 844})
        self.upload("model.xml", COMPRESSIBLE)
        expect(self.page.locator("#count")).to_have_text("1")
        self.page.locator(".finding").first.click()
        self.shot("ponsel.jpg")
        for width in (390, 320):
            self.page.set_viewport_size({"width": width, "height": 844})
            self.assertLessEqual(self.page.evaluate("document.documentElement.scrollWidth"), width)
        self.upload("ganda.xml", '<mxGraphModel><root><mxCell id="0"/><mxCell id="0"/></root></mxGraphModel>')
        expect(self.page.get_by_role("status")).to_contain_text("ganda")
        expect(self.page.locator("#count")).to_have_text("1")


if __name__ == "__main__":
    unittest.main(verbosity=2)
