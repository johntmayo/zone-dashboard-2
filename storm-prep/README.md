# Altagether storm & debris flow prep page

A static site with no build step. Serve this folder as is (e.g. GitHub Pages, Netlify or Vercel).

```
index.html                           the whole page (HTML, CSS and JS in one file)
assets/altagether-logo-white.png     header logo and favicon
assets/sandbags/*.jpg                sandbag figures from LA County Public Works' sandbagging instructions
pdfs/sandbagging-instructions.pdf    full County sandbagging instructions, linked from the sandbag section
```

## Live "Right now" banner
In the browser, the page calls LA County's public Genasys layer:
`https://services.arcgis.com/RmCCgQtiZLDCtblq/arcgis/rest/services/Public_Emergency_Map_GENASYS_Alert_Warning_Area/FeatureServer/0/query`
- Altadena filter: `ActiveStat = 'Active' AND zone_id LIKE '%-ALD-%'`. Only these zones set the color, headline, and the "leave now" / "be ready" line.
- A second query lists other active zones that touch the box `-118.185,34.165,-118.10,34.23` (WGS84 envelope). They appear in a collapsed "Also active just outside Altadena" note and never change the banner color or headline.
- It refreshes every 5 minutes. The banner is red when any Altadena zone is under an Evacuation Order, yellow for warnings only, green when nothing is active in Altadena, and gray if the Altadena request fails. The gray state links to Genasys Protect.
- No API key is needed. After deploying, open the page and confirm the banner loads. ArcGIS Online normally allows cross-origin requests.

## Downloads
The four County PDFs link to John's Google Drive. Those files must stay shared as "Anyone with the link can view".

## Checklist
Checkmarks are saved in the visitor's browser (localStorage key `altagether-storm-checklist-v1`). Nothing is sent anywhere.
