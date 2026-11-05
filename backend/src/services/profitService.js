const db = require('../db');
const { v4: uuidv4 } = require('uuid');

class ProfitService {
  calculateProfitMetrics({
    seed_cost,
    fertilizer_cost,
    pesticide_cost,
    labor_cost,
    irrigation_machinery_cost,
    other_costs,
    estimated_yield_kg,
    market_price_per_kg,
  }) {
    // Exact mathematical deterministic computation
    const total_cost = 
      parseFloat(seed_cost || 0) +
      parseFloat(fertilizer_cost || 0) +
      parseFloat(pesticide_cost || 0) +
      parseFloat(labor_cost || 0) +
      parseFloat(irrigation_machinery_cost || 0) +
      parseFloat(other_costs || 0);

    const projected_revenue = parseFloat(estimated_yield_kg) * parseFloat(market_price_per_kg);
    const projected_profit = projected_revenue - total_cost;
    const roi_percentage = total_cost > 0 
      ? parseFloat(((projected_profit / total_cost) * 100).toFixed(2)) 
      : 0;

    const break_even_price = estimated_yield_kg > 0 
      ? parseFloat((total_cost / estimated_yield_kg).toFixed(2)) 
      : 0;

    const break_even_yield = market_price_per_kg > 0
      ? parseFloat((total_cost / market_price_per_kg).toFixed(2))
      : 0;

    const costBreakdown = {
      seed: { amount: parseFloat(seed_cost || 0), pct: total_cost > 0 ? ((seed_cost / total_cost) * 100).toFixed(1) : 0 },
      fertilizer: { amount: parseFloat(fertilizer_cost || 0), pct: total_cost > 0 ? ((fertilizer_cost / total_cost) * 100).toFixed(1) : 0 },
      pesticide: { amount: parseFloat(pesticide_cost || 0), pct: total_cost > 0 ? ((pesticide_cost / total_cost) * 100).toFixed(1) : 0 },
      labor: { amount: parseFloat(labor_cost || 0), pct: total_cost > 0 ? ((labor_cost / total_cost) * 100).toFixed(1) : 0 },
      irrigation_machinery: { amount: parseFloat(irrigation_machinery_cost || 0), pct: total_cost > 0 ? ((irrigation_machinery_cost / total_cost) * 100).toFixed(1) : 0 },
      other: { amount: parseFloat(other_costs || 0), pct: total_cost > 0 ? ((other_costs / total_cost) * 100).toFixed(1) : 0 },
    };

    return {
      total_cost: parseFloat(total_cost.toFixed(2)),
      estimated_yield_kg: parseFloat(estimated_yield_kg),
      market_price_per_kg: parseFloat(market_price_per_kg),
      projected_revenue: parseFloat(projected_revenue.toFixed(2)),
      projected_profit: parseFloat(projected_profit.toFixed(2)),
      roi_percentage,
      break_even_price,
      break_even_yield_kg: break_even_yield,
      costBreakdown,
      currency: 'INR',
      method: 'Deterministic Agricultural Financial Formula'
    };
  }

  async saveProfitAnalysis(farmId, cropCycleId, inputData) {
    const metrics = this.calculateProfitMetrics(inputData);
    const id = `profit-${uuidv4()}`;

    await db.query(
      `INSERT INTO profit_analyses (
        id, farm_id, crop_cycle_id, seed_cost, fertilizer_cost, pesticide_cost,
        labor_cost, irrigation_machinery_cost, other_costs, total_cost,
        estimated_yield_kg, market_price_per_kg, projected_revenue,
        projected_profit, roi_percentage, break_even_price
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)`,
      [
        id,
        farmId,
        cropCycleId,
        inputData.seed_cost,
        inputData.fertilizer_cost,
        inputData.pesticide_cost,
        inputData.labor_cost,
        inputData.irrigation_machinery_cost,
        inputData.other_costs,
        metrics.total_cost,
        metrics.estimated_yield_kg,
        metrics.market_price_per_kg,
        metrics.projected_revenue,
        metrics.projected_profit,
        metrics.roi_percentage,
        metrics.break_even_price,
      ]
    );

    return {
      id,
      farm_id: farmId,
      crop_cycle_id: cropCycleId,
      ...metrics,
      created_at: new Date().toISOString()
    };
  }

  async getProfitAnalyses(farmId) {
    const result = await db.query(
      `SELECT pa.*, cc.crop_name, cc.crop_variety 
       FROM profit_analyses pa
       JOIN crop_cycles cc ON pa.crop_cycle_id = cc.id
       WHERE pa.farm_id = $1
       ORDER BY pa.created_at DESC`,
      [farmId]
    );
    return result.rows;
  }
}

module.exports = new ProfitService();
