const db = require('../db');
const { v4: uuidv4 } = require('uuid');
const { HttpError } = require('../middleware/errorHandler');

const COST_FIELDS = ['seed_cost', 'fertilizer_cost', 'pesticide_cost', 'labor_cost', 'irrigation_machinery_cost', 'other_costs'];
const r2 = (v) => Math.round(v * 100) / 100;

class ProfitService {
  /**
   * Deterministic profit arithmetic. Costs not entered count as 0 (shown as such);
   * yield and price are required.
   */
  calculateProfitMetrics(input) {
    const yieldKg = Number(input.estimated_yield_kg);
    const price = Number(input.market_price_per_kg);
    if (!(yieldKg > 0) || !(price > 0)) {
      throw new HttpError(422, 'Estimated yield (kg) and market price (INR/kg) are required.', {
        status: 'insufficient_data',
        missing_fields: [!(yieldKg > 0) && 'estimated_yield_kg', !(price > 0) && 'market_price_per_kg'].filter(Boolean),
      });
    }
    const costs = Object.fromEntries(COST_FIELDS.map((f) => [f, Number(input[f]) || 0]));
    const totalCost = COST_FIELDS.reduce((s, f) => s + costs[f], 0);
    const revenue = yieldKg * price;
    const profit = revenue - totalCost;
    const pct = (v) => (totalCost > 0 ? r2((v / totalCost) * 100) : 0);

    return {
      ...costs,
      total_cost: r2(totalCost),
      estimated_yield_kg: yieldKg,
      market_price_per_kg: price,
      projected_revenue: r2(revenue),
      projected_profit: r2(profit),
      roi_percentage: totalCost > 0 ? r2((profit / totalCost) * 100) : null,
      break_even_price: r2(totalCost / yieldKg),
      break_even_yield_kg: r2(totalCost / price),
      costBreakdown: {
        seed: { amount: costs.seed_cost, pct: pct(costs.seed_cost) },
        fertilizer: { amount: costs.fertilizer_cost, pct: pct(costs.fertilizer_cost) },
        pesticide: { amount: costs.pesticide_cost, pct: pct(costs.pesticide_cost) },
        labor: { amount: costs.labor_cost, pct: pct(costs.labor_cost) },
        irrigation_machinery: { amount: costs.irrigation_machinery_cost, pct: pct(costs.irrigation_machinery_cost) },
        other: { amount: costs.other_costs, pct: pct(costs.other_costs) },
      },
      costs_not_entered: COST_FIELDS.filter((f) => input[f] === undefined || input[f] === null || input[f] === ''),
      currency: 'INR',
      method: 'revenue = yield x price; profit = revenue - total cost',
    };
  }

  async saveProfitAnalysis(farmId, cropCycleId, inputData) {
    const m = this.calculateProfitMetrics(inputData);
    const id = `profit-${uuidv4()}`;
    await db.query(
      `INSERT INTO profit_analyses (
        id, farm_id, crop_cycle_id, crop_name, area_acres, seed_cost, fertilizer_cost, pesticide_cost,
        labor_cost, irrigation_machinery_cost, other_costs, total_cost,
        estimated_yield_kg, market_price_per_kg, projected_revenue, projected_profit, roi_percentage, break_even_price
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18)`,
      [id, farmId, cropCycleId || null, inputData.crop_name || null, inputData.area_acres || inputData.farm_area_acres || null,
        m.seed_cost, m.fertilizer_cost, m.pesticide_cost, m.labor_cost, m.irrigation_machinery_cost, m.other_costs, m.total_cost,
        m.estimated_yield_kg, m.market_price_per_kg, m.projected_revenue, m.projected_profit, m.roi_percentage ?? 0, m.break_even_price]
    );
    return { id, farm_id: farmId, crop_cycle_id: cropCycleId || null, crop_name: inputData.crop_name || null, ...m, created_at: new Date().toISOString() };
  }

  async getProfitAnalyses(farmId) {
    const result = await db.query(
      `SELECT pa.*, COALESCE(pa.crop_name, cc.crop_name) AS crop_name, cc.crop_variety
         FROM profit_analyses pa
         LEFT JOIN crop_cycles cc ON pa.crop_cycle_id = cc.id
        WHERE pa.farm_id = $1
        ORDER BY pa.created_at DESC
        LIMIT 100`,
      [farmId]
    );
    return result.rows;
  }
}

module.exports = new ProfitService();
