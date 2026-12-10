import json
import subprocess
import unittest
import os
import re

ROOT_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

class TestCoachingStaffSlots(unittest.TestCase):
    def setUp(self):
        with open(os.path.join(ROOT_DIR, 'data.js'), 'r', encoding='utf-8') as f:
            data_js = f.read()
        with open(os.path.join(ROOT_DIR, 'models.js'), 'r', encoding='utf-8') as f:
            models_js = f.read()
        with open(os.path.join(ROOT_DIR, 'match-engine.js'), 'r', encoding='utf-8') as f:
            match_js = f.read()
        with open(os.path.join(ROOT_DIR, 'main.js'), 'r', encoding='utf-8') as f:
            main_js = f.read()
        self.js = data_js + '\n' + models_js + '\n' + match_js + '\n' + main_js

    def test_coaches_database_structure(self):
        self.assertIn("const COACHES_DATABASE = {", self.js)
        self.assertIn("attacking:", self.js)
        self.assertIn("defending:", self.js)
        self.assertIn("goalkeeping:", self.js)
        self.assertIn("fitness:", self.js)

    def test_create_initial_coaches(self):
        self.assertIn("function createInitialCoaches(", self.js)
        self.assertIn("function ensureClubCoaches(", self.js)
        self.assertIn("function getClubCoachingStaffWeeklyWage(", self.js)
        self.assertIn("function getClubCoachingEffects(", self.js)

    def test_payroll_includes_coaches(self):
        self.assertIn("getClubCoachingStaffWeeklyWage(club)", self.js)
        self.assertIn("coachAnnual = coachWeekly * 52", self.js)

    def test_growth_effects(self):
        self.assertIn("coaches.attacking", self.js)
        self.assertIn("coaches.defending", self.js)
        self.assertIn("coaches.goalkeeping", self.js)
        self.assertIn("coaches.fitness", self.js)

    def test_match_simulation_effects(self):
        self.assertIn("getClubCoachingEffects(homeClub)", self.js)
        self.assertIn("hCoaching.attMult", self.js)
        self.assertIn("hCoaching.defSuppression", self.js)
        self.assertIn("hCoaching.gkSaveBonus", self.js)
        self.assertIn("coaching.staDrainMult", self.js)

    def test_panel_rendering(self):
        self.assertIn("function renderCoachingStaffPanel()", self.js)
        self.assertIn("openCoachHireModal(", self.js)
        self.assertIn("closeCoachHireModal(", self.js)
        self.assertIn("hireCoach(", self.js)
        self.assertIn("extendCoachContract(", self.js)
        self.assertIn("releaseExpiredCoach(", self.js)
        self.assertIn("openCoachRenewalDecisionModal(", self.js)
        self.assertIn("sackCoach(", self.js)

    def test_coach_contract_years_and_expiry_flow(self):
        self.assertIn("contractYears:", self.js)
        self.assertIn("pendingCoachRenewalDecision", self.js)
        self.assertIn("function getExpiredPlayerCoaches(", self.js)
        self.assertIn("function hasPendingCoachRenewalDecision(", self.js)
        self.assertIn("function blockIfPendingCoachRenewalDecision(", self.js)
        self.assertIn("open-coach-renewal-decision", self.js)
        self.assertIn("hired_attacking", self.js)
        self.assertIn("contract_renewed", self.js)
        self.assertIn("contract_expired_leave", self.js)
        self.assertIn("function getCoachBuyoutFee(", self.js)

    def test_coach_buyout_fee_calculation(self):
        node_script = r"""
const fs = require('fs');
const vm = require('vm');
const path = require('path');

const root = process.argv[2];
const modelsCode = fs.readFileSync(path.join(root, 'models.js'), 'utf8');
const match = modelsCode.match(/function getCoachBuyoutFee\(coach\)\s*\{[\s\S]*?\n\}/);
if (!match) throw new Error('getCoachBuyoutFee not found');

const sandbox = {};
vm.createContext(sandbox);
vm.runInContext(match[0], sandbox);
const fn = sandbox.getCoachBuyoutFee;

console.log(JSON.stringify({
  nullCoach: fn(null),
  expiredZero: fn({ weeklyWage: 30, contractYears: 0 }),
  negativeYears: fn({ weeklyWage: 30, contractYears: -1 }),
  oneYear20k: fn({ weeklyWage: 20, contractYears: 1 }),
  twoYears20k: fn({ weeklyWage: 20, contractYears: 2 }),
  threeYears35k: fn({ weeklyWage: 35, contractYears: 3 }),
  minFloorTinyWage: fn({ weeklyWage: 1, contractYears: 1 })
}));
"""
        proc = subprocess.run(
            ['node', '-', ROOT_DIR],
            input=node_script,
            capture_output=True,
            text=True,
            encoding='utf-8',
            check=True,
        )
        res = json.loads(proc.stdout.strip())
        self.assertEqual(res['nullCoach'], 0)
        self.assertEqual(res['expiredZero'], 0)
        self.assertEqual(res['negativeYears'], 0)
        self.assertEqual(res['oneYear20k'], 416)
        self.assertEqual(res['twoYears20k'], 832)
        self.assertEqual(res['threeYears35k'], 2184)
        self.assertEqual(res['minFloorTinyWage'], 50)

    def test_fictional_staff_names(self):
        # 監督・コーチ名に実在もじり名（ガルディス、クロップ、ファーガソン等）が残っていないこと
        parody_names = ['ガルディス', 'クロップ', 'ファーガソン', 'アンチェス', 'シメオーニ', 'モウリーニ', 'フリック風', 'ベルク', 'シュマイケル', 'カンナバ']
        for p in parody_names:
            self.assertNotIn(f"'{p}'", self.js)
            self.assertNotIn(f'"{p}"', self.js)
        # 動的生成関数の存在確認
        self.assertIn("function generateRandomStaffName(", self.js)

if __name__ == '__main__':
    unittest.main()
