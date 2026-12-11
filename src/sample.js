'use strict';

const Demo = [
  '<mxfile><diagram name="Pengumpulan tugas">',
  '<mxGraphModel><root>',
  '<mxCell id="0"/><mxCell id="1" parent="0"/>',
  '<mxCell id="unggah" value="Unggah tugas" vertex="1" parent="1"><mxGeometry x="80" y="92" width="170" height="82" as="geometry"/></mxCell>',
  '<mxCell id="validasi" value="Validasi unggahan" vertex="1" parent="1"><mxGeometry x="212" y="131" width="178" height="68" as="geometry"/></mxCell>',
  '<mxCell id="simpan" value="Penyimpanan" vertex="1" parent="1"><mxGeometry x="461" y="91" width="174" height="76" as="geometry"/></mxCell>',
  '<mxCell id="panel" value="Panel peninjauan" vertex="1" parent="1"><mxGeometry x="452" y="254" width="188" height="75" as="geometry"/></mxCell>',
  '<mxCell id="alur" value="Alur dokumen" edge="1" parent="1" source="unggah" target="simpan">',
  '<mxGeometry relative="1" as="geometry"><Array as="points"><mxPoint x="143" y="290"/><mxPoint x="679" y="290"/></Array></mxGeometry></mxCell>',
  '<mxCell id="hilang" value="Pemeriksaan lanjutan" edge="1" parent="1" source="validasi" target="review">',
  '<mxGeometry relative="1" as="geometry"><Array as="points"><mxPoint x="342" y="231"/></Array></mxGeometry></mxCell>',
  '</root></mxGraphModel></diagram><diagram name="Halaman tanpa temuan">',
  '<mxGraphModel><root><mxCell id="0"/><mxCell id="1" parent="0"/>',
  '<mxCell id="a" value="Berkas masuk" vertex="1" parent="1"><mxGeometry x="10" y="20" width="170" height="65" as="geometry"/></mxCell>',
  '<mxCell id="b" value="Berkas diterima" vertex="1" parent="1"><mxGeometry x="279" y="20" width="170" height="65" as="geometry"/></mxCell>',
  '<mxCell id="c" edge="1" parent="1" source="a" target="b"><mxGeometry relative="1" as="geometry"/></mxCell>',
  '</root></mxGraphModel></diagram></mxfile>',
].join('');
