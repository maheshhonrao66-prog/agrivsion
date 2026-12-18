const { v4: uuidv4 } = require('uuid');
const db = require('../db');

const VALID_STATUS = ['pending', 'completed', 'skipped'];
const VALID_PRIORITY = ['low', 'medium', 'high', 'urgent'];

async function getTasks(req, res, next) {
  try {
    const result = await db.query('SELECT * FROM farming_tasks WHERE farm_id = $1 ORDER BY due_date ASC, created_at ASC', [req.farm.id]);
    res.json({ success: true, tasks: result.rows });
  } catch (err) {
    next(err);
  }
}

async function createTask(req, res, next) {
  try {
    const { title, description, category, due_date, priority, status } = req.body;
    const id = `task-${uuidv4()}`;
    await db.query(
      `INSERT INTO farming_tasks (id, farm_id, crop_cycle_id, title, description, category, due_date, priority, is_ai_generated, evidence_source, status)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,false,NULL,$9)`,
      [id, req.farm.id, req.cropCycle?.id || null, title, description || null, category || 'general', due_date, priority || 'medium', status || 'pending']
    );
    const created = await db.query('SELECT * FROM farming_tasks WHERE id = $1', [id]);
    res.status(201).json({ success: true, message: 'Task created', task: created.rows[0] });
  } catch (err) {
    next(err);
  }
}

async function updateTask(req, res, next) {
  try {
    const { taskId } = req.params;
    const b = req.body || {};
    const status = b.status ? String(b.status).toLowerCase() : null;
    const priority = b.priority ? String(b.priority).toLowerCase().replace('normal', 'medium') : null;
    if (status && !VALID_STATUS.includes(status)) return res.status(400).json({ success: false, error: `status must be one of ${VALID_STATUS.join(', ')}` });
    if (priority && !VALID_PRIORITY.includes(priority)) return res.status(400).json({ success: false, error: `priority must be one of ${VALID_PRIORITY.join(', ')}` });
    if (b.due_date && !/^\d{4}-\d{2}-\d{2}/.test(b.due_date)) return res.status(400).json({ success: false, error: 'due_date must be YYYY-MM-DD' });

    const result = await db.query(
      `UPDATE farming_tasks SET status = COALESCE($1, status), title = COALESCE($2, title), description = COALESCE($3, description),
         due_date = COALESCE($4, due_date), priority = COALESCE($5, priority), updated_at = CURRENT_TIMESTAMP
       WHERE id = $6 AND farm_id = $7`,
      [status, b.title ? String(b.title).slice(0, 255) : null, b.description ?? null, b.due_date || null, priority, taskId, req.farm.id]
    );
    if (!result.rowCount) return res.status(404).json({ success: false, error: 'Task not found on this farm.' });
    const updated = await db.query('SELECT * FROM farming_tasks WHERE id = $1 AND farm_id = $2', [taskId, req.farm.id]);
    res.json({ success: true, message: 'Task updated', task: updated.rows[0] });
  } catch (err) {
    next(err);
  }
}

async function deleteTask(req, res, next) {
  try {
    const result = await db.query('DELETE FROM farming_tasks WHERE id = $1 AND farm_id = $2', [req.params.taskId, req.farm.id]);
    if (!result.rowCount) return res.status(404).json({ success: false, error: 'Task not found on this farm.' });
    res.json({ success: true, message: 'Task deleted' });
  } catch (err) {
    next(err);
  }
}
// Generate intelligent AI calendar updates tailored to active crop, phenological stage & weather
async function generateCalendarTasks(req, res, next) {
  try {
    const farmId = req.farm.id;

    // 1. Fetch active crop cycle
    const activeCropRes = await db.query(
      "SELECT * FROM crop_cycles WHERE farm_id = $1 AND status = 'active' ORDER BY sowing_date DESC LIMIT 1",
      [farmId]
    );
    const activeCrop = activeCropRes.rows[0] || null;

    const cropName = activeCrop ? (activeCrop.crop_name || 'Crop') : 'Agricultural';
    const cropVariety = activeCrop?.crop_variety ? ` (${activeCrop.crop_variety})` : '';
    const stage = (activeCrop?.growth_stage || 'Vegetative').toLowerCase();

    // Helper to format date offset
    const getDateStr = (daysAhead) => {
      const d = new Date(Date.now() + daysAhead * 86400000);
      return d.toISOString().split('T')[0];
    };

    let taskTemplates = [];

    if (!activeCrop) {
      // General Farm Preparation Schedule
      taskTemplates = [
        {
          title: 'Comprehensive Soil Health Card Sampling',
          description: 'Extract representative core samples across field management zones for NPK, micronutrient and organic carbon testing.',
          category: 'scouting',
          due_date: getDateStr(1),
          priority: 'high',
        },
        {
          title: 'Irrigation Header & Drip Filter Flushing',
          description: 'Backwash disc/screen filters and inspect dripline pressure gauges to eliminate mineral buildup.',
          category: 'irrigation',
          due_date: getDateStr(3),
          priority: 'medium',
        },
        {
          title: 'Pre-Planting Well-Rotted FYM Incorporation',
          description: 'Distribute 4-5 tonnes/acre of decomposed farmyard manure or vermicompost to elevate soil biological activity.',
          category: 'fertilizer',
          due_date: getDateStr(7),
          priority: 'medium',
        },
        {
          title: 'Laser Land Leveling & Bund Inspection',
          description: 'Ensure uniform field gradient and clear irrigation channels to prevent water stagnation during irrigation.',
          category: 'general',
          due_date: getDateStr(12),
          priority: 'medium',
        },
        {
          title: 'Pre-Sowing Weed Seed Bank Solarization',
          description: 'Execute shallow stale seedbed cultivation or solarization to minimize broadleaf weed emergence.',
          category: 'scouting',
          due_date: getDateStr(18),
          priority: 'low',
        },
      ];
    } else if (stage.includes('sow') || stage.includes('germin')) {
      // Sowing & Germination Stage
      taskTemplates = [
        {
          title: `${cropName}${cropVariety}: Germination Soil Wetting`,
          description: `Deliver gentle 15-20 mm equivalent micro-irrigation to maintain optimal seedbed moisture without crusting.`,
          category: 'irrigation',
          due_date: getDateStr(0),
          priority: 'high',
        },
        {
          title: `${cropName}: Basal Biofertilizer & Starter Dosing`,
          description: `Apply Azotobacter / PSB / mycorrhizal inoculants along the seed furrow to stimulate early lateral root development.`,
          category: 'fertilizer',
          due_date: getDateStr(3),
          priority: 'high',
        },
        {
          title: `${cropName}: Emergence Uniformity & Gap Filling`,
          description: `Count seedling emergence percentage; re-sow missing pockets within 7-10 days of primary planting.`,
          category: 'scouting',
          due_date: getDateStr(6),
          priority: 'medium',
        },
        {
          title: `${cropName}: Prophylactic Root Rot & Damping-Off Drench`,
          description: `Root drench with Trichoderma viride (10 g/L) or Copper Oxychloride to prevent soil-borne seedling blights.`,
          category: 'pest_control',
          due_date: getDateStr(11),
          priority: 'high',
        },
        {
          title: `${cropName}: First Intercultural Shallow Hoeing`,
          description: `Break the soil surface crust and eliminate early flush of annual grasses around seedling stems.`,
          category: 'scouting',
          due_date: getDateStr(16),
          priority: 'medium',
        },
      ];
    } else if (stage.includes('flowering') || stage.includes('bloom')) {
      // Flowering & Anthesis Stage
      taskTemplates = [
        {
          title: `${cropName}${cropVariety}: Regulated Moisture Stabilization`,
          description: `Maintain steady soil moisture in root zone. Avoid dry-wet extremes to prevent blossom abscission (flower drop).`,
          category: 'irrigation',
          due_date: getDateStr(0),
          priority: 'urgent',
        },
        {
          title: `${cropName}: Soluble Boron & Zinc Blossom Spray`,
          description: `Apply foliar spray of Disodium Octaborate (0.1%) + Chelated Zinc to enhance pollen tube elongation and fruit set.`,
          category: 'fertilizer',
          due_date: getDateStr(2),
          priority: 'high',
        },
        {
          title: `${cropName}: Blossom & Inflorescence Pest Scouting`,
          description: `Inspect flower clusters with hand lens for Thrips, Mites, or Flower Moths. Record economic threshold levels.`,
          category: 'scouting',
          due_date: getDateStr(5),
          priority: 'high',
        },
        {
          title: `${cropName}: Install Pheromone Traps & Sticky Cards`,
          description: `Deploy 5 yellow sticky traps and 4 species-specific pheromone delta traps per acre for bio-surveillance.`,
          category: 'pest_control',
          due_date: getDateStr(9),
          priority: 'medium',
        },
        {
          title: `${cropName}: Potassium Nitrate (13-0-45) Booster Dose`,
          description: `Apply water-soluble 13-0-45 via fertigation (3 kg/acre) to satisfy peak reproductive potassium demand.`,
          category: 'fertilizer',
          due_date: getDateStr(14),
          priority: 'medium',
        },
      ];
    } else if (stage.includes('grain') || stage.includes('fruit') || stage.includes('fill')) {
      // Grain Filling / Fruit Development Stage
      taskTemplates = [
        {
          title: `${cropName}${cropVariety}: Fruit & Grain Swelling Irrigation`,
          description: `Ensure continuous moisture availability. High evapotranspiration demand requires deep irrigation every 3-4 days.`,
          category: 'irrigation',
          due_date: getDateStr(0),
          priority: 'urgent',
        },
        {
          title: `${cropName}: Sulfate of Potash (0-0-50) Nutrient Application`,
          description: `Fertigate with Sulfate of Potash (SOP) to boost sugar translocation, grain weight, and fruit firmness.`,
          category: 'fertilizer',
          due_date: getDateStr(3),
          priority: 'high',
        },
        {
          title: `${cropName}: Fruit Borer & Fungal Mildew Scouting`,
          description: `Scan maturing fruit clusters for borer holes, fruit fly punctures, and downy mildew sporulation.`,
          category: 'scouting',
          due_date: getDateStr(7),
          priority: 'high',
        },
        {
          title: `${cropName}: Targeted Bio-Protection / Fruit Fly Trapping`,
          description: `Recharge methyl eugenol pheromone lures and apply targeted IPM biopesticide if trap catches exceed 5 flies/day.`,
          category: 'pest_control',
          due_date: getDateStr(12),
          priority: 'medium',
        },
        {
          title: `${cropName}: Pre-Harvest Moisture Profiling`,
          description: `Assess physiological maturity signs; plan gradual irrigation tapering 10-14 days ahead of scheduled cut.`,
          category: 'irrigation',
          due_date: getDateStr(18),
          priority: 'medium',
        },
      ];
    } else if (stage.includes('matur') || stage.includes('harvest') || stage.includes('ripen')) {
      // Maturity & Harvesting Stage
      taskTemplates = [
        {
          title: `${cropName}${cropVariety}: Pre-Harvest Readiness Inspection`,
          description: `Verify physiological maturity indicators (grain moisture <14% or fruit brix rating) across all field blocks.`,
          category: 'harvest',
          due_date: getDateStr(0),
          priority: 'urgent',
        },
        {
          title: `${cropName}: Final Irrigation Termination`,
          description: `Cease irrigation to allow field soil to firm up for machinery and prevent post-harvest mold contamination.`,
          category: 'irrigation',
          due_date: getDateStr(2),
          priority: 'high',
        },
        {
          title: `${cropName}: Clean Crate, Tool & Storage Sanitization`,
          description: `Disinfect harvesting shears, crates, and covered aggregation sheds to prevent post-harvest transit losses.`,
          category: 'general',
          due_date: getDateStr(4),
          priority: 'medium',
        },
        {
          title: `${cropName}: Execute Primary Morning Harvest Run`,
          description: `Harvest during cool morning hours (6:00 AM - 10:30 AM) to maintain field freshness and minimize thermal degradation.`,
          category: 'harvest',
          due_date: getDateStr(7),
          priority: 'urgent',
        },
        {
          title: `${cropName}: Post-Harvest Residue Shredding & Recycling`,
          description: `Incorporate crop biomass back into soil with mulcher/rotavator to restore organic carbon for the next rotation.`,
          category: 'general',
          due_date: getDateStr(15),
          priority: 'medium',
        },
      ];
    } else {
      // Standard Vegetative Stage
      taskTemplates = [
        {
          title: `${cropName}${cropVariety}: Scheduled Micro-Drip Irrigation Cycle`,
          description: `Deliver 25-30 mm equivalent via drip system based on evapotranspiration (ET0) and root zone depth.`,
          category: 'irrigation',
          due_date: getDateStr(0),
          priority: 'high',
        },
        {
          title: `${cropName}: Primary Nitrogen Top-Dressing Split`,
          description: `Band application of Urea (or Neem-coated Urea) during active vegetative canopy growth.`,
          category: 'fertilizer',
          due_date: getDateStr(3),
          priority: 'high',
        },
        {
          title: `${cropName}: Lower Canopy Pest & Sucking Insect Check`,
          description: `Inspect lower leaf surfaces for Whiteflies, Aphids, and early leaf spots. Record economic injury thresholds.`,
          category: 'scouting',
          due_date: getDateStr(6),
          priority: 'medium',
        },
        {
          title: `${cropName}: Preventive Neem Bio-Spray (Azadirachtin)`,
          description: `Prophylactic spray of Neem oil (1500 ppm @ 3 ml/L) in late afternoon to discourage oviposition by foliar pests.`,
          category: 'pest_control',
          due_date: getDateStr(10),
          priority: 'medium',
        },
        {
          title: `${cropName}: Micronutrient Foliar Formulation (Zn + Fe + Mg)`,
          description: `Spray multichellated micronutrient mixture (0.5%) to optimize leaf chlorophyll density and vegetative vigor.`,
          category: 'fertilizer',
          due_date: getDateStr(15),
          priority: 'medium',
        },
        {
          title: `${cropName}: Inter-Row Canopy Weed Management`,
          description: `Clear weeds competing with root zone for water and nutrients; inspect mulch line integrity.`,
          category: 'scouting',
          due_date: getDateStr(21),
          priority: 'low',
        },
      ];
    }

    // Regenerating replaces earlier pending auto-generated tasks instead of duplicating them.
    const evidenceSource = 'Generic growth-stage checklist (not field-specific; adjust doses to your soil test and local advice)';
    const insertedIds = [];
    await db.transaction(async (tx) => {
      await tx.query("DELETE FROM farming_tasks WHERE farm_id = $1 AND is_ai_generated = true AND status = 'pending'", [farmId]);
      for (const t of taskTemplates) {
        const id = `task-${uuidv4()}`;
        await tx.query(
          `INSERT INTO farming_tasks (id, farm_id, crop_cycle_id, title, description, category, due_date, priority, is_ai_generated, evidence_source, status)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,true,$9,'pending')`,
          [id, farmId, activeCrop?.id || null, t.title, t.description, t.category, t.due_date, t.priority, evidenceSource]
        );
        insertedIds.push(id);
      }
    });
    const insertedTasks = (await db.query('SELECT * FROM farming_tasks WHERE id = ANY($1) ORDER BY due_date', [insertedIds])).rows;

    res.status(201).json({
      success: true,
      message: `Generated ${insertedTasks.length} checklist tasks for ${activeCrop ? `${cropName} (${activeCrop.growth_stage})` : 'farm preparation'}.`,
      count: insertedTasks.length,
      tasks: insertedTasks,
    });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  getTasks,
  createTask,
  updateTask,
  deleteTask,
  generateCalendarTasks,
};
