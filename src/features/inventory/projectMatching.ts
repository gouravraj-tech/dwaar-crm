export interface MatchRequirement {
  budget_min: number | null;
  budget_max: number | null;
  bhk: number | null;
  location: string | null;
}

export interface MatchProject {
  id: string;
  name: string;
  city: string | null;
  locality: string | null;
  price_min: number | null;
  price_max: number | null;
  units: Array<{ price: number; bhk: number; availability: string }>;
}

export interface ProjectMatch {
  project: MatchProject;
  score: number;
  reason: string;
  matchingAvailableUnits: number;
}

export function rankProjectMatches(requirement: MatchRequirement, projects: MatchProject[]): ProjectMatch[] {
  const hasBudget = requirement.budget_min != null || requirement.budget_max != null;
  const hasBhk = requirement.bhk != null;
  const location = requirement.location?.trim().toLowerCase() ?? '';
  return projects.map((project) => {
    const available = project.units.filter((unit) => unit.availability === 'available');
    const matchingUnits = available.filter((unit) => {
      const fitsBhk = requirement.bhk == null || unit.bhk === requirement.bhk;
      const fitsMin = requirement.budget_min == null || unit.price >= requirement.budget_min;
      const fitsMax = requirement.budget_max == null || unit.price <= requirement.budget_max;
      return fitsBhk && fitsMin && fitsMax;
    });
    const prices = available.map((unit) => unit.price).filter((price) => Number.isFinite(price) && price > 0);
    const min = prices.length ? Math.min(...prices) : project.price_min;
    const max = prices.length ? Math.max(...prices) : project.price_max;
    const budgetFits = hasBudget && min != null && max != null &&
      (requirement.budget_min == null || max >= requirement.budget_min) &&
      (requirement.budget_max == null || min <= requirement.budget_max);
    const budgetScore = !hasBudget ? 0 : budgetFits ? 60 : 0;
    const bhkFits = hasBhk && available.some((unit) => unit.bhk === requirement.bhk);
    const bhkScore = !hasBhk ? 0 : bhkFits ? 25 : 0;
    const locations = [project.city, project.locality].filter((value): value is string => Boolean(value)).map((value) => value.toLowerCase());
    const locationFits = Boolean(location && locations.some((value) => value.includes(location) || location.includes(value)));
    const locationScore = !location ? 0 : locationFits ? 15 : 0;
    const reasons = [budgetFits ? 'Fits budget' : null, bhkFits ? `${requirement.bhk} BHK available` : null, locationFits ? 'Locality matches' : null].filter(Boolean);
    return {
      project,
      score: budgetScore + bhkScore + locationScore,
      reason: reasons.length ? reasons.join(', ') : 'No requirement criteria match',
      matchingAvailableUnits: matchingUnits.length,
    };
  }).filter((match) => match.score > 0).sort((a, b) => b.score - a.score || a.project.name.localeCompare(b.project.name));
}
