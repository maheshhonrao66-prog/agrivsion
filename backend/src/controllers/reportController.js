const { v4: uuidv4 } = require('uuid');
const db = require('../db');

// List reports and recent prediction history for a farm.
async function getReports(req, res, next) {
  try {
    const farmId = req.farm.id;
    const reports = await db.query('SELECT * FROM reports WHERE farm_id = $1 ORDER BY created_at DESC LIMIT 100', [farmId]);
    const predictions = await db.query(
      `SELECT pr.id, pr.request_id, pr.module_type, pr.prediction_output_json, pr.confidence_score, pr.evidence_json,
              pr.is_reliable, pr.created_at, rq.input_snapshot_json, rq.created_at AS requested_at
         FROM prediction_requests rq
         LEFT JOIN prediction_results pr ON pr.request_id = rq.id
        WHERE rq.farm_id = $1
        ORDER BY rq.created_at DESC
        LIMIT 50`,
      [farmId]
    );
    res.json({
      success: true,
      reports: reports.rows,
      predictionHistory: predictions.rows.map((p) => ({ ...p, created_at: p.created_at || p.requested_at })),
    });
  } catch (err) {
    next(err);
  }
}

async function generateReport(req, res, next) {
  try {
    const { report_type, title, summary_markdown, data_snapshot } = req.body || {};
    const snapshot = JSON.stringify(data_snapshot || {});
    if (snapshot.length > 500000) return res.status(413).json({ success: false, error: 'Report data is too large.' });
    const reportId = `rep-${uuidv4()}`;
    await db.query(
      `INSERT INTO reports (id, farm_id, report_type, title, summary_markdown, data_snapshot_json)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [reportId, req.farm.id, String(report_type || 'farm_summary').slice(0, 64), String(title || 'Farm Status Report').slice(0, 255),
        String(summary_markdown || '').slice(0, 100000), snapshot]
    );
    const created = await db.query('SELECT * FROM reports WHERE id = $1', [reportId]);
    res.status(201).json({ success: true, message: 'Report saved', report: created.rows[0] });
  } catch (err) {
    next(err);
  }
}
// Record ground-truth outcome (actual yield / harvest date) against the latest prediction for a crop cycle.
async function recordOutcome(req, res, next) {
  try {
    const farmId = req.farm.id;
    const { crop_cycle_id, actual_yield_kg_per_acre, actual_harvest_date } = req.body;
    // crop_cycle_id ownership is verified by requireFarmOwnership (req.cropCycle).
    if (!req.cropCycle) return res.status(404).json({ success: false, error: 'Crop cycle not found on this farm.' });
    if (actual_yield_kg_per_acre == null && !actual_harvest_date) {
      return res.status(400).json({ success: false, error: 'Provide actual_yield_kg_per_acre and/or actual_harvest_date.' });
    }

    let yieldOutcome = null;
    let harvestOutcome = null;

    if (actual_yield_kg_per_acre != null) {
      const pred = (await db.query(
        'SELECT * FROM yield_predictions WHERE farm_id = $1 AND crop_cycle_id = $2 ORDER BY created_at DESC LIMIT 1',
        [farmId, crop_cycle_id]
      )).rows[0];
      if (pred) {
        const absErr = Math.abs(pred.predicted_yield_kg_per_acre - actual_yield_kg_per_acre);
        const errorPct = Math.round((absErr / actual_yield_kg_per_acre) * 10000) / 100;
        await db.query(
          'UPDATE yield_predictions SET actual_yield_kg_per_acre = $1, error_pct = $2, updated_at = CURRENT_TIMESTAMP WHERE id = $3',
          [actual_yield_kg_per_acre, errorPct, pred.id]
        );
        yieldOutcome = { predictedYield: pred.predicted_yield_kg_per_acre, actualYield: actual_yield_kg_per_acre, absoluteError: absErr, errorPercentage: errorPct };
      } else {
        yieldOutcome = { actualYield: actual_yield_kg_per_acre, note: 'No yield prediction was recorded for this crop cycle.' };
      }
    }

    if (actual_harvest_date) {
      const hPred = (await db.query(
        'SELECT * FROM harvest_predictions WHERE farm_id = $1 AND crop_cycle_id = $2 ORDER BY created_at DESC LIMIT 1',
        [farmId, crop_cycle_id]
      )).rows[0];
      if (hPred) {
        const diffDays = Math.round((Date.parse(actual_harvest_date) - Date.parse(hPred.estimated_harvest_date)) / 86400000);
        await db.query('UPDATE harvest_predictions SET actual_harvest_date = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2', [actual_harvest_date, hPred.id]);
        harvestOutcome = { estimatedDate: hPred.estimated_harvest_date, actualDate: actual_harvest_date, varianceDays: diffDays };
      } else {
        harvestOutcome = { actualDate: actual_harvest_date, note: 'No harvest prediction was recorded for this crop cycle.' };
      }
      await db.query(
        "UPDATE crop_cycles SET status = 'harvested', growth_stage = 'Harvested', updated_at = CURRENT_TIMESTAMP WHERE id = $1 AND farm_id = $2",
        [crop_cycle_id, farmId]
      );
    }

    res.json({ success: true, message: 'Outcome recorded', yieldOutcome, harvestOutcome });
  } catch (err) {
    next(err);
  }
}
module.exports = {
  getReports,
  generateReport,
  recordOutcome,
};
