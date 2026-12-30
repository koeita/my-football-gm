import os
import unittest
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent


class TestStadium3DViewer(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.html = (ROOT_DIR / 'index.html').read_text(encoding='utf-8')
        cls.stadium3d_js = (ROOT_DIR / 'stadium-3d.js').read_text(encoding='utf-8')
        cls.storage_js = (ROOT_DIR / 'storage.js').read_text(encoding='utf-8')
        cls.main_js = (ROOT_DIR / 'main.js').read_text(encoding='utf-8')
        cls.css = (ROOT_DIR / 'style.css').read_text(encoding='utf-8')

    def test_1_vendor_and_script_load_order(self):
        """ローカル同梱Three.jsとGLTFLoaderが存在し、stadium-3d.js が main.js より前に読み込まれること"""
        vendor_path = ROOT_DIR / 'assets' / 'vendor' / 'three.min.js'
        self.assertTrue(vendor_path.exists(), 'assets/vendor/three.min.js is missing')
        self.assertGreater(vendor_path.stat().st_size, 200_000)

        gltf_loader_path = ROOT_DIR / 'assets' / 'vendor' / 'GLTFLoader.js'
        self.assertTrue(gltf_loader_path.exists(), 'assets/vendor/GLTFLoader.js is missing')
        self.assertGreater(gltf_loader_path.stat().st_size, 40_000)

        models_readme = ROOT_DIR / 'assets' / 'models' / 'stadiums' / 'README.md'
        self.assertTrue(models_readme.exists(), 'assets/models/stadiums/README.md is missing')

        s3d_pos = self.html.find('src="stadium-3d.js')
        main_pos = self.html.find('src="main.js')
        self.assertGreater(s3d_pos, 0)
        self.assertGreater(main_pos, s3d_pos)
        self.assertIn("assets/vendor/three.min.js", self.stadium3d_js)
        self.assertIn("assets/vendor/GLTFLoader.js", self.stadium3d_js)
        self.assertIn("assets/models/stadiums", self.stadium3d_js)
        self.assertIn("function loadGlbTemplate(", self.stadium3d_js)
        self.assertIn("function buildGlbStadiumGroup(", self.stadium3d_js)
        self.assertIn("isSharedGlbAsset", self.stadium3d_js)

    def test_2_all_eight_stadium_presets_supported(self):
        """全8種のスタジアムIDとGLBバイナリが揃い、旧プロシージャル3D生成コードが撤去されていること"""
        expected_ids = [
            'community_park',
            'borough_ground',
            'county_arena',
            'heritage_ground',
            'compact_fortress',
            'modern_bowl',
            'sky_arch_dome',
            'grand_cathedral',
        ]
        for sid in expected_ids:
            self.assertIn(f"'{sid}'", self.stadium3d_js, f'Missing 3D id {sid}')
            glb_path = ROOT_DIR / 'assets' / 'models' / 'stadiums' / f'{sid}.glb'
            self.assertTrue(glb_path.exists(), f'Missing generated GLB: {glb_path}')
            self.assertGreater(glb_path.stat().st_size, 100_000, f'GLB too small: {glb_path}')
            with glb_path.open('rb') as f:
                self.assertEqual(f.read(4), b'glTF', f'Invalid GLB header: {glb_path}')

        self.assertIn('THREE.PMREMGenerator', self.stadium3d_js)
        self.assertIn('THREE.ACESFilmicToneMapping', self.stadium3d_js)
        self.assertIn('THREE.PCFSoftShadowMap', self.stadium3d_js)
        self.assertIn('disposeGroup', self.stadium3d_js)
        self.assertIn('visibilitychange', self.stadium3d_js)
        # 不要になった旧プロシージャル3D生成コードが残っていないこと
        self.assertNotIn('function buildStadiumSceneGroup(', self.stadium3d_js)
        self.assertNotIn('createBrickTexture', self.stadium3d_js)
        self.assertNotIn('createCorrugatedRoofTexture', self.stadium3d_js)

    def test_3_settings_toggle_and_storage_persistence(self):
        """環境設定に 3Dスタジアム表示 ON/OFF トグルと 3D画質切替があり、storage.js で永続化されること"""
        self.assertIn('id="setting-stadium-3d"', self.html)
        self.assertIn('id="setting-stadium-3d-label"', self.html)
        self.assertIn('stadium3dEnabled: true', self.storage_js)
        self.assertIn('parsed.stadium3dEnabled', self.storage_js)
        self.assertIn("getElementById('setting-stadium-3d')", self.storage_js)

        self.assertIn('id="setting-stadium-3d-quality"', self.html)
        self.assertIn('id="setting-stadium-3d-quality-seg"', self.html)
        self.assertIn("stadium3dQuality: 'high'", self.storage_js)
        self.assertIn('parsed.stadium3dQuality', self.storage_js)
        self.assertIn('Stadium3DViewer.setQualityMode', self.storage_js)
        self.assertIn('function getQualityProfile(', self.stadium3d_js)
        self.assertIn('function setQualityMode(', self.stadium3d_js)
        self.assertIn('getQualityMode', self.stadium3d_js)
        self.assertIn('setQualityMode', self.stadium3d_js)

    def test_5_match_camera_modes_and_ally_nameplates(self):
        """環境設定での試合4視点（TV/VIP席/ベンチ裏/ゴール裏）切替・TV中央固定ズーム・全8スタジアム対応・味方頭上ラベルがあること"""
        match_engine_js = (ROOT_DIR / 'match-engine.js').read_text(encoding='utf-8')
        # 試合中バーではなく環境設定側に配置されていること
        self.assertNotIn('id="match-cam-mode-bar"', self.html)
        self.assertIn('id="setting-match-camera-mode"', self.html)
        self.assertIn('id="setting-match-camera-mode-seg"', self.html)
        for mode in ['tv', 'vip', 'bench', 'goal']:
            self.assertIn(f'data-cam-mode-val="{mode}"', self.html)
        self.assertIn("matchCameraMode: 'tv'", self.storage_js)
        self.assertIn('parsed.matchCameraMode', self.storage_js)
        self.assertIn('Stadium3DViewer.setMatchCameraMode', self.storage_js)
        self.assertIn('function computeMatchViewAnchors(', self.stadium3d_js)
        self.assertIn('function setMatchCameraMode(', self.stadium3d_js)
        self.assertIn('function getMatchCameraMode(', self.stadium3d_js)
        self.assertIn('targetFov', self.stadium3d_js)
        self.assertIn('_isGoalCamActive', self.stadium3d_js)
        self.assertIn('function redrawAllyMiniLabel(', self.stadium3d_js)
        self.assertIn('allyLabelEntries', self.stadium3d_js)
        self.assertIn('getMatchPlayerSide()', match_engine_js)
        self.assertNotIn('syncMatchCameraModeBar()', match_engine_js)

    def test_4_main_js_integration_and_css_hooks(self):
        """興行画面へのマウント・HUD切替・タブ/モーダル終了時アンマウントとCSSが揃っていること"""
        for sym in [
            'function syncCommercialStadium3dMount(',
            'function syncCommercialTicket3dMount(',
            'function buildCommercialSeatZoneBarHtml(',
            'data-stadium-3d-mount',
            "act === 'toggle-stadium-3d-mode'",
            'Stadium3DViewer.mount(',
            'Stadium3DViewer.unmount()',
            'Stadium3DViewer.updateSeatMapState(',
        ]:
            self.assertIn(sym, self.main_js, f'Missing main.js hook: {sym}')

        # 昼/夜切替は廃止し夜（ナイター）専用であること
        self.assertNotIn('toggle-stadium-3d-time', self.main_js)
        self.assertNotIn('setTimeOfDay', self.stadium3d_js)
        self.assertIn('Mat_Seats', self.stadium3d_js)
        self.assertIn('Mat_Secondary', self.stadium3d_js)
        self.assertIn('CUTAWAY_NODE_RE', self.stadium3d_js)
        self.assertIn('buildSeatZoneOverlays', self.stadium3d_js)
        self.assertIn('updateSeatMapState', self.stadium3d_js)
        self.assertIn('buildNightAtmosphereEffects', self.stadium3d_js)
        self.assertIn('buildScrollingLedRibbons', self.stadium3d_js)
        self.assertIn('createLedBoardTexture', self.stadium3d_js)
        self.assertIn('createVolumetricBeamMesh', self.stadium3d_js)

        for css_sym in [
            '.commercial-stadium-stage.is-3d-active .commercial-stadium-2d-layer',
            '.commercial-seatmap-stage.is-3d-active .commercial-seatmap-2d-layer',
            '.commercial-seat-zone-bar',
            '.stadium-3d-mount',
            '.stadium-3d-canvas',
            '.stadium-3d-hud',
            '.stadium-3d-hud-btn',
        ]:
            self.assertIn(css_sym, self.css, f'Missing CSS rule: {css_sym}')

    def test_6_seated_sectors_and_instanced_seats(self):
        """区画分け・階段通路・立体個別シート(InstancedMesh)・座席連動観客が実装されていること"""
        gen_py = (ROOT_DIR / 'scripts' / 'generate_stadium_glbs.py').read_text(encoding='utf-8')
        for sym in [
            'def gen_aisle_image(',
            'Mat_Aisle',
            'Bowl_Aisles',
            'Bowl_AisleRails',
            'Bowl_FrontParapet',
            '_Step_Blocks',
        ]:
            self.assertIn(sym, gen_py, f'Missing GLB sector symbol: {sym}')
        self.assertNotIn('Bowl_VomitoryOpenings', gen_py)

        for sym in [
            'function extractStadiumSeatSlots(',
            'function createStadiumSeatGeometry(',
            'function buildInstancedStadiumSeats(',
            'Stadium_InstancedSeats',
            'Mat_Aisle',
            'render3dSeats',
            'seatSlotCount',
            'instancedSeatCount',
        ]:
            self.assertIn(sym, self.stadium3d_js, f'Missing seated sector hook: {sym}')
        self.assertNotIn('tex.repeat.set(4, 4)', self.stadium3d_js)


if __name__ == '__main__':
    unittest.main()
