// Builds activity.json for the portfolio. Run by .github/workflows/update-activity.yml
const fs = require("fs");

const user = process.env.GH_USER || "i7griffin";
const token = process.env.GH_TOKEN;

async function api(path, options = {}) {
  const res = await fetch("https://api.github.com" + path, {
    ...options,
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${token}`,
      "User-Agent": user,
    },
  });
  if (!res.ok) throw new Error(`${path}: ${res.status} ${await res.text()}`);
  return res.json();
}

async function main() {
  if (!token) throw new Error("GH_TOKEN is not set");

  const query = `query($login: String!) {
    user(login: $login) {
      contributionsCollection {
        contributionCalendar { weeks { contributionDays { date contributionCount } } }
      }
    }
  }`;
  const gql = await api("/graphql", {
    method: "POST",
    body: JSON.stringify({ query, variables: { login: user } }),
  });
  if (gql.errors) throw new Error(JSON.stringify(gql.errors));

  const days = {};
  for (const w of gql.data.user.contributionsCollection.contributionCalendar.weeks)
    for (const d of w.contributionDays)
      if (d.contributionCount) days[d.date] = d.contributionCount;

  const events = await api(`/users/${user}/events/public?per_page=30`);
  const recent = events.slice(0, 5).map((e) => ({ type: e.type, created_at: e.created_at, repo: e.repo.name }));

  const all = [];
  for (let page = 1; ; page++) {
    const batch = await api(`/users/${user}/repos?sort=pushed&per_page=100&page=${page}`);
    all.push(...batch);
    if (batch.length < 100) break;
  }
  const repos = all.map((r) => ({
    name: r.name, html_url: r.html_url, fork: r.fork, language: r.language,
    description: r.description, pushed_at: r.pushed_at,
  }));

  fs.writeFileSync("activity.json", JSON.stringify({ generated: new Date().toISOString(), days, recent, repos }));
  console.log(`Wrote ${repos.length} repos, ${Object.keys(days).length} active days`);
}

main().catch((err) => { console.error(err); process.exit(1); });
