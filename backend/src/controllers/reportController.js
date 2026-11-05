const { v4: uuidv4 } = require('uuid');
const db = require('../db');

// List all reports for a farm
async function getReports(req, res, next) {
  try {
    const { farmId } = req.params;
    const reports = await db.query(
      'SELECT * FROM reports WHERE farm_id = $1 ORDER BY created_at DESC',
      [farmId]
    );

    // Fetch prediction requests for this farm
    const reqs = await db.query(
      'SELECT * FROM prediction_requests WHERE farm_id = $1 ORDER BY created_at DESC LIMIT 50',
      [farmId]
    );

    let predictions = [];
    if (reqs.rows && reqs.rows.length > 0) {
      const allResults = await db.query('SELECT * FROM prediction_results ORDER BY created_at DESC');
      const resultsMap = new Map();
      (allResults.rows || []).forEach(r => {
        if (!resultsMap.has(r.request_id)) {
          resultsMap.set(r.request_id, r);
        }
      });

      predictions = reqs.rows.map(rq => {
        const pr = resultsMap.get(rq.id) || {};
        return {
          ...pr,
          request_id: rq.id,
          module_type: rq.module_type,
          input_snapshot_json: rq.input_snapshot_json,
          requested_at: rq.created_at,
          created_at: pr.created_at || rq.created_at,
        };
      });
    }

    res.json({
      success: true,
      reports: reports.rows || [],
      predictionHistory: predictions,
    });
  } catch (err) {
    next(err);
  }
}

// Generate new comprehensive farm audit report
async function generateReport(req, res, next) {
  try {
    const { farmId } = req.params;
    const { report_type, title, summary_markdown, data_snapshot } = req.body;

    const reportId = `rep-${uuidv4()}`;
    await db.query(
      `INSERT INTO reports (id, farm_id, report_type, title, summary_markdown, data_snapshot_json)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [reportId, farmId, report_type || 'comprehensive_audit', title || 'Agronomic Farm Status Report', summary_markdown || '', JSON.stringify(data_snapshot || {})]
    );

    const created = await db.query('SELECT * FROM reports WHERE id = $1', [reportId]);
    res.status(201).json({
      success: true,
      message: 'Report saved successfully',
      report: created.rows[0],
    });
  } catch (err) {
    next(err);
  }
}

// Record Outcome Tracking (Actual yield and actual harvest date)
async function recordOutcome(req, res, next) {
  try {
    const { farmId } = req.params;
    let { crop_cycle_id, actual_yield_kg_per_acre, actual_harvest_date } = req.body;

    // Resolve crop cycle if not provided
    if (!crop_cycle_id) {
      const activeCycle = await db.query(
        "SELECT * FROM crop_cycles WHERE farm_id = $1 ORDER BY created_at DESC LIMIT 1",
        [farmId]
      );
      if (activeCycle.rows && activeCycle.rows.length > 0) {
        crop_cycle_id = activeCycle.rows[0].id;
      } else {
        crop_cycle_id = 'general';
      }
    }

    let yieldUpdate = null;
    let harvestUpdate = null;

    // 1. Update yield prediction with actuals & compute error
    if (actual_yield_kg_per_acre !== undefined && actual_yield_kg_per_acre !== null) {
      let predRes = null;
      if (crop_cycle_id && crop_cycle_id !== 'general') {
        predRes = await db.query(
          'SELECT * FROM yield_predictions WHERE farm_id = $1 AND crop_cycle_id = $2 ORDER BY created_at DESC LIMIT 1',
          [farmId, crop_cycle_id]
        );
      }
      if (!predRes || !predRes.rows || predRes.rows.length === 0) {
        predRes = await db.query(
          'SELECT * FROM yield_predictions WHERE farm_id = $1 ORDER BY created_at DESC LIMIT 1',
          [farmId]
        );
      }

      if (predRes && predRes.rows && predRes.rows.length > 0) {
        const pred = predRes.rows[0];
        const predictedYield = pred.predicted_yield_kg_per_acre;
        const errorPct = parseFloat((((Math.abs(predictedYield - actual_yield_kg_per_acre)) / actual_yield_kg_per_acre) * 100).toFixed(2));

        await db.query(
          `UPDATE yield_predictions SET
            actual_yield_kg_per_acre = $1,
            error_pct = $2,
            updated_at = CURRENT_TIMESTAMP
           WHERE id = $3`,
          [actual_yield_kg_per_acre, errorPct, pred.id]
        );

        yieldUpdate = {
          predictedYield,
          actualYield: actual_yield_kg_per_acre,
          absoluteError: Math.abs(predictedYield - actual_yield_kg_per_acre),
          errorPercentage: errorPct,
        };
      }
    }

    // 2. Update harvest prediction with actual harvest date
    if (actual_harvest_date) {
      let hRes = null;
      if (crop_cycle_id && crop_cycle_id !== 'general') {
        hRes = await db.query(
          'SELECT * FROM harvest_predictions WHERE farm_id = $1 AND crop_cycle_id = $2 ORDER BY created_at DESC LIMIT 1',
          [farmId, crop_cycle_id]
        );
      }
      if (!hRes || !hRes.rows || hRes.rows.length === 0) {
        hRes = await db.query(
          'SELECT * FROM harvest_predictions WHERE farm_id = $1 ORDER BY created_at DESC LIMIT 1',
          [farmId]
        );
      }

      if (hRes && hRes.rows && hRes.rows.length > 0) {
        const hPred = hRes.rows[0];
        const estDate = new Date(hPred.estimated_harvest_date).getTime();
        const actDate = new Date(actual_harvest_date).getTime();
        const diffDays = Math.round((actDate - estDate) / (1000 * 60 * 60 * 24));

        await db.query(
          `UPDATE harvest_predictions SET
            actual_harvest_date = $1,
            updated_at = CURRENT_TIMESTAMP
           WHERE id = $2`,
          [actual_harvest_date, hPred.id]
        );

        harvestUpdate = {
          estimatedDate: hPred.estimated_harvest_date,
          actualDate: actual_harvest_date,
          varianceDays: diffDays,
        };
      }

      // Mark crop cycle status as harvested if valid cycle exists
      if (crop_cycle_id && crop_cycle_id !== 'general') {
        await db.query(
          "UPDATE crop_cycles SET status = 'harvested' WHERE id = $1 AND farm_id = $2",
          [crop_cycle_id, farmId]
        );
      }
    }

    res.json({
      success: true,
      message: 'Ground-truth outcome recorded successfully for model verification',
      yieldOutcome: yieldUpdate,
      harvestOutcome: harvestUpdate,
    });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  getReports,
  generateReport,
  recordOutcome,
};
