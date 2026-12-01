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
- Filter: `ActiveStat = 'Active' AND (IncidentNm = 'Eaton Fire' OR zone_id LIKE '%-ALD-%')`
- It refreshes every 5 minutes. The banner is red when any zone is under an Evacuation Order, yellow for warnings only, green when nothing is active, and gray if the request fails. The gray state links to Genasys Protect.
- No API key is needed. After deploying, open the page and confirm the banner loads. ArcGIS Online normally allows cross-origin requests.

## Downloads
The four County PDFs link to John's Google Drive. Those files must stay shared as "Anyone with the link can view".

## Checklist
Checkmarks are saved in the visitor's browser (localStorage key `altagether-storm-checklist-v1`). Nothing is sent anywhere.
