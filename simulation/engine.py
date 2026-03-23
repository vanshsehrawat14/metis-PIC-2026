import numpy as np


class MonteCarloEngine:
    def __init__(self, n_simulations=1000):
        self.n_sims = n_simulations

    def run_vectorized(self, attendance, staffing, price, weather, transit):
        att   = np.atleast_1d(np.asarray(attendance, dtype=float))[:, np.newaxis]
        staff = np.atleast_1d(np.asarray(staffing,   dtype=float))[:, np.newaxis]
        prc   = np.atleast_1d(np.asarray(price,       dtype=float))[:, np.newaxis]

        n_configs  = att.shape[0]
        base_noise = np.random.normal(0, 0.05, (n_configs, self.n_sims))

        # Correlated noise: heat degrades capacity while inflating demand
        capacity_noise = 1.0 + base_noise - (weather * 0.15)
        demand_noise   = 1.0 + (base_noise * 0.5) + (weather * 0.1)

        # Non-linear price elasticity — demand collapses sharply above $200
        price_elasticity = np.where(
            prc <= 200,
            1.0 - (prc / 1000),
            np.exp(-(prc - 200) / 100),
        )
        demand = att * price_elasticity * demand_noise

        # Transit degradation reduces effective service throughput
        transit_efficiency = 1.0 - ((1.0 - transit) * 0.25)
        capacity = (staff * 45 * transit_efficiency) * capacity_noise

        # Kingman G/G/1 approximation; utilization capped at 0.98 (balking model)
        utilization = np.clip(demand / np.maximum(capacity, 1), 0.1, 0.98)
        wait_time   = (utilization / (1.001 - utilization)) * (1.0 + weather) * 2.0

        # Risk metrics derived from utilization and wait
        congestion_risk = 1.0 / (1.0 + np.exp(-12.0 * (utilization - 0.85)))
        breakdown_prob  = np.clip((wait_time / 90.0) ** 2 + (weather * 0.1), 0, 1)

        # Financials
        staff_cost = staff * 350
        revenue    = (prc * demand) - staff_cost

        # Human Experience Score — exponential wait penalty after 15-minute threshold
        wait_penalty = np.where(
            wait_time < 15,
            wait_time * 0.5,
            7.5 + (wait_time - 15) ** 1.5 * 0.2,
        )
        hes = np.clip(100 - wait_penalty - (congestion_risk * 30) - (weather * 15), 0, 100)

        def pct(arr, q):
            return np.percentile(arr, q, axis=1)

        return {
            # Wait time
            "wait_mean": np.mean(wait_time, axis=1),
            "wait_p10":  pct(wait_time, 10),
            "wait_p90":  pct(wait_time, 90),
            "wait_std":  np.std(wait_time, axis=1),
            # Congestion
            "cong_mean": np.mean(congestion_risk, axis=1),
            "cong_p10":  pct(congestion_risk, 10),
            "cong_p90":  pct(congestion_risk, 90),
            "cong_std":  np.std(congestion_risk, axis=1),
            # Breakdown
            "brk_mean":  np.mean(breakdown_prob, axis=1),
            "brk_p10":   pct(breakdown_prob, 10),
            "brk_p90":   pct(breakdown_prob, 90),
            "brk_std":   np.std(breakdown_prob, axis=1),
            # Revenue
            "rev_mean":  np.mean(revenue, axis=1),
            "rev_p10":   pct(revenue, 10),
            "rev_p90":   pct(revenue, 90),
            "rev_std":   np.std(revenue, axis=1),
            # Human Experience Score
            "hes_mean":  np.mean(hes, axis=1),
            "hes_p10":   pct(hes, 10),
            "hes_p90":   pct(hes, 90),
            # Utilization
            "util_mean": np.mean(utilization, axis=1),
        }
