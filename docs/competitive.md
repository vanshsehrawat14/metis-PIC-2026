# Competitive Landscape

Analysis of crowd management, venue simulation, and event intelligence platforms.

Last updated: 2026-04-10

---

## Platforms Reviewed

1. Crowd Dynamics (Mott MacDonald)
2. MASS Motion (Oasys / Arup)
3. Legion Analytics (Verint Systems)
4. Riskpal
5. Pathfinder (Thunderhead Engineering)
6. SimWalk (Savannah Simulations)

---

## 1. Crowd Dynamics — Mott MacDonald

**What they do:** Crowd Dynamics is Mott MacDonald's specialist crowd engineering practice. They offer pedestrian simulation, crowd risk assessment, venue design review, and event safety consultancy. Their work is primarily used for stadium design validation (capacity, egress), major infrastructure projects (Wembley, Tottenham Hotspur Stadium), and large-scale event safety planning (Notting Hill Carnival, major UK sporting events).

**Delivery model:** Consulting services only. No self-service software product. Projects are bespoke engagements with Mott MacDonald engineers. Outputs are reports and simulation visualizations delivered by consultants.

**Pricing:** Consulting day-rate (~£1,200–£2,500/day based on UK engineering market rates). Projects typically run £15,000–£200,000+ depending on scope. Not publicly listed.

**Strengths:**
- Deep engineering credibility — their models are cited in UK Safety at Sports Grounds legislation (Green Guide)
- Highest-fidelity physical simulation (agent-based, physics-informed pedestrian movement)
- Trusted by local authorities for regulatory submission
- Strong network in UK/European venue design and public safety licensing

**Weaknesses:**
- Not a software product — no self-service capability
- Slow delivery (weeks to months for a project)
- Expensive for operational/planning use cases that don't require regulatory sign-off
- Vegas-specific venue knowledge is thin (UK-centric practice)
- No current public-context overlays

**Where Metis differentiates:** Metis is a decision-support tool for event operators, not a regulatory sign-off product. Our delivery is browser-based and measured in seconds for typical arena-scale cases, not weeks. We target venue ops managers making day-to-day decisions, not civil engineers designing stadiums. We are not competing for Green Guide submission work.

---

## 2. MASS Motion — Oasys (Arup Group)

**What they do:** MASS Motion is a commercial pedestrian simulation software from Oasys, Arup's software subsidiary. It is an agent-based simulation platform used for crowd flow analysis — primarily in the design phase: stadium egress, transit station design, airport terminal capacity. Users include architects, transport planners, and safety engineers.

**Delivery model:** Licensed software (Windows desktop application). Annual software license + training. Primarily used by engineering firms, not venue operators directly.

**Pricing:** Software license approximately $15,000–$30,000/year (estimated from Oasys product tier pricing). Not publicly listed. Enterprise contracts for large engineering firms.

**Strengths:**
- Technically the gold standard for physical pedestrian simulation — bidirectional flow, stair capacity, LOS mapping
- High spatial fidelity (CAD import, 3D environment)
- Widely used for regulatory submissions in UK/EU/Australia
- Deep integration with BIM workflows

**Weaknesses:**
- Requires CAD/BIM data for the venue — not available for most venues in public domain
- Steep learning curve — requires trained simulation engineers
- Desktop application, not cloud-native or SaaS
- No weather, traffic, or operational data integration
- No Monte Carlo uncertainty quantification exposed to users
- Not designed for operational real-time use
- Expensive for anything beyond design-phase work

**Where Metis differentiates:** MASS Motion requires building plans and a simulation engineer to run it. METIS runs from public venue data in a browser without any CAD files. MASS Motion answers "can 50,000 people exit this stadium safely within 8 minutes?" — METIS answers "given tonight's weather and traffic, what staffing plan maximizes revenue while keeping wait time under 10 minutes?" These are different questions for different buyers.

---

## 3. Legion Analytics — Verint Systems

**What they do:** Legion (acquired by Verint, now marketed as Verint Workforce Management with Legion technology) is an AI-powered workforce management platform. Originally focused on retail and hospitality, it does demand forecasting and staff scheduling optimization. In the venue context, it's used for concession staffing, retail scheduling, and labor optimization.

**Delivery model:** SaaS subscription. Primarily sold to enterprise HR/workforce teams at large venues, retail chains, and hospitality operators.

**Pricing:** Enterprise SaaS, approximately $50–$200/employee/year based on market data from comparable WFM platforms. Not publicly listed.

**Strengths:**
- Strong labor scheduling and demand forecasting (ML-driven)
- Integration with HR systems (payroll, scheduling) that venue ops teams already use
- Real proven deployments at large venues (e.g., stadium food & beverage operations)
- Solid compliance and labor law tracking features

**Weaknesses:**
- Not a crowd safety or congestion simulation tool — it's workforce management
- No weather, traffic, or external demand-side modeling
- No queueing theory or Monte Carlo simulation
- No venue-level map visualization or spatial intelligence
- Does not model the relationship between staffing decisions and guest experience outcomes

**Where Metis differentiates:** Different product category. Legion/Verint solves "how many cashiers do I schedule for Saturday?" with historical demand patterns. METIS solves "given 50,000 attendees in a heat advisory with a major convention in town, what's the probability my current staffing plan causes a breakdown?" We model the physics of the crowd; they model the labor law compliance of the schedules. A venue would use both — they are complementary, not head-to-head.

---

## 4. Riskpal

**What they do:** Riskpal is an online risk assessment platform — a guided questionnaire tool for generating event risk assessments. It's used by event organizers to produce documentation for local authority licensing submissions: crowd safety plans, risk registers, emergency procedure templates.

**Delivery model:** SaaS subscription. Self-service. Targets event organizers, production companies, and venues needing to document and submit safety plans.

**Pricing:** Subscription-based, approximately £50–£200/month (SMB-friendly). Publicly listed pricing available on their website.

**Strengths:**
- Very easy to use — no technical expertise required
- Produces professional documentation required for UK event licenses
- Template library covers most standard event types
- Affordable for small to mid-size event operators

**Weaknesses:**
- Not a simulation tool — it's a documentation/compliance tool
- No quantitative crowd modeling, no queueing theory, no Monte Carlo
- No predictive capability — it documents plans, doesn't optimize them
- No real-time or near-real-time analytics
- No venue-specific intelligence or spatial analysis

**Where Metis differentiates:** Riskpal is essentially a smart form. It produces a risk register for a planning meeting. METIS tells you whether your plan will work before the event — and what to change if it won't. Our output is a decision, not a document. These are completely different use cases, though a venue might use both: Riskpal for the license application, METIS for the operational plan.

---

## 5. Pathfinder — Thunderhead Engineering

**What they do:** Pathfinder is a fire and life safety egress simulation tool from Thunderhead Engineering (makers of PyroSim). It models emergency evacuation scenarios — evacuation time, flow through exits, exit capacity. Used primarily by fire safety engineers for code compliance and building design.

**Delivery model:** Licensed desktop software. Annual or perpetual license. Sold to fire safety engineering firms.

**Pricing:** Approximately $2,000–$4,000/year for a single license. Publicly listed.

**Strengths:**
- Well-validated against life safety codes (IBC, NFPA 101)
- Standard tool for fire safety engineering submissions
- Good visualization of egress flows

**Weaknesses:**
- Emergency egress only — not designed for normal-operation event ingress/congestion
- No weather, traffic, or operational context
- No revenue optimization or staffing recommendation
- Requires building plans and fire safety engineering expertise

**Where Metis differentiates:** Pathfinder models "can everyone exit in an emergency?" METIS models normal operational congestion — the 90% of events that are not emergencies but still generate long queues, unhappy guests, and revenue loss. Different physics, different question, different buyer.

---

## 6. SimWalk — Savannah Simulations

**What they do:** SimWalk is a Swiss pedestrian simulation software for architectural and urban planning use cases. Similar to MASS Motion — agent-based, CAD-integrated, used by architects and planners for pedestrian flow studies in transit hubs, airports, shopping centers, and stadia.

**Delivery model:** Licensed software + consulting services. Sold to engineering firms.

**Pricing:** Similar to MASS Motion tier — enterprise desktop license, ~$10,000–$25,000/year estimated. Not publicly listed.

**Strengths:**
- Strong European market presence (Swiss engineering pedigree)
- Good visualization; integration with architectural workflows

**Weaknesses:**
- Same category as MASS Motion — design-phase tool, requires CAD/BIM, engineering expertise
- Not operational intelligence
- No external data integration (weather, traffic)

**Where Metis differentiates:** Same argument as MASS Motion. SimWalk is a design tool; METIS is an operations tool.

---

## Summary Matrix

| Platform | Delivery | Quantitative Simulation | Weather/Traffic Integration | Real-Time / Operational | Self-Service | Price Range |
|---------|----------|------------------------|---------------------------|------------------------|-------------|------------|
| Crowd Dynamics (Mott MacDonald) | Consulting | ✅ High-fidelity | ❌ | ❌ | ❌ | £15k–£200k/project |
| MASS Motion (Oasys/Arup) | Licensed software | ✅ High-fidelity | ❌ | ❌ | ⚠️ (needs engineer) | $15k–$30k/year |
| Legion (Verint) | SaaS | ✅ WFM/demand forecast | ❌ | ⚠️ | ✅ | $50–$200/employee/yr |
| Riskpal | SaaS | ❌ (compliance docs) | ❌ | ❌ | ✅ | £50–£200/month |
| Pathfinder (Thunderhead) | Licensed software | ✅ Egress only | ❌ | ❌ | ⚠️ | $2k–$4k/year |
| SimWalk (Savannah) | Licensed software | ✅ High-fidelity | ❌ | ❌ | ⚠️ (needs engineer) | $10k–$25k/year |
| **METIS** | **SaaS (browser)** | **✅ Monte Carlo + queueing network** | **✅ ERA5 + NDOT** | **✅** | **✅** | **TBD** |

---

## Where Competitors Are Stronger

**Where we must be honest:**

- **Physical simulation fidelity:** MASS Motion and MASS Motion-class tools produce far more spatially accurate pedestrian simulations. Our Kingman G/G/1 model is mathematically correct for aggregate queue analysis, but it doesn't model individual pedestrian paths, bidirectional flows in corridors, or spatial bottlenecks in the way agent-based tools do. If a venue needs to validate their emergency egress plan to a fire authority, they need Pathfinder or MASS Motion — not METIS.

- **Regulatory credibility:** Crowd Dynamics reports carry weight in UK/EU regulatory submissions. METIS is not positioned as a regulatory tool and should not be sold as one until we have empirical validation data from real events.

- **Enterprise integration:** Legion/Verint has deep integrations with HR, scheduling, and POS systems. We currently have no integrations with venue management systems. This matters for large venues with existing operations tech stacks.

- **Historical track record:** All competitors above have deployable case studies from real venues. We don't yet — this is a significant gap for enterprise sales.

## Where Metis Differentiates

1. **Speed-to-insight:** No other tool in this set delivers queueing + weather + traffic + venue intelligence in a single browser session without CAD files or consulting engagements.

2. **External data integration:** ERA5 weather, NDOT traffic, venue profiles, and transit data are baked in. No other platform in this category does this for Las Vegas venues specifically.

3. **Decision framing:** We output actionable recommendations ("add 2 security lanes" or "this staffing level has 34% breakdown probability") — not simulation videos or risk registers.

4. **Las Vegas specialization:** Deep venue intelligence for 17 modeled Las Vegas venue profiles is a defensible moat. We know Allegiant Stadium's AADT corridor, Monorail walking access, and event-corridor traffic multipliers. No competitor has this baked into their product.

5. **Cost:** We expect to be materially cheaper than MASS Motion or Crowd Dynamics for operational use cases. A venue operations team can plausibly afford a METIS subscription; a bespoke consulting engagement for every event is a much higher-cost model.

6. **Uncertainty quantification:** Monte Carlo output with percentile bands on core metrics is our differentiator vs. deterministic tools (Riskpal, workforce schedulers). We show the distribution, not just a point estimate.
