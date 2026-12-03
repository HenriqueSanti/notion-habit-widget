export default async function handler(req, res) {
  const NOTION_TOKEN = process.env.NOTION_TOKEN;
  const DATABASE_ID = process.env.NOTION_DATABASE_ID;
  const DATE_PROP_NAME = process.env.DATE_PROP_NAME || "Data"; // Nome da sua coluna de data

  const { period = "month" } = req.query;

  // Calcula a data inicial com base no filtro escolhido
  const now = new Date();
  let startDate = new Date();
  if (period === "week") {
    startDate.setDate(now.getDate() - 7);
  } else if (period === "month") {
    startDate.setDate(now.getDate() - 30);
  } else if (period === "year") {
    startDate.setFullYear(now.getFullYear() - 1);
  }

  const isoStart = startDate.toISOString().split("T")[0];

  try {
    let hasMore = true;
    let nextCursor = undefined;
    let allPages = [];

    // Paginação para garantir que pegue todos os dias do ano (limite de 100 por vez)
    while (hasMore) {
      const response = await fetch(`https://api.notion.com/v1/databases/${DATABASE_ID}/query`, {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${NOTION_TOKEN}`,
          "Notion-Version": "2022-06-28",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          start_cursor: nextCursor,
          filter: {
            property: DATE_PROP_NAME,
            date: {
              on_or_after: isoStart,
            },
          },
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        return res.status(response.status).json({ error: data.message });
      }

      allPages = allPages.concat(data.results);
      hasMore = data.has_more;
      nextCursor = data.next_cursor;
    }

    // Contagem automática de todas as propriedades do tipo "checkbox"
    const habitCounts = {};
    const totalDays = allPages.length;

    allPages.forEach((page) => {
      const props = page.properties;
      for (const [propName, propValue] of Object.entries(props)) {
        if (propValue.type === "checkbox") {
          if (habitCounts[propName] === undefined) {
            habitCounts[propName] = 0;
          }
          if (propValue.checkbox === true) {
            habitCounts[propName] += 1;
          }
        }
      }
    });

    // Transforma em array e ordena do MENOR desempenho para o MAIOR
    const sortedHabits = Object.entries(habitCounts)
      .map(([name, count]) => ({
        name,
        count,
        percentage: totalDays > 0 ? Math.round((count / totalDays) * 100) : 0,
      }))
      .sort((a, b) => a.count - b.count);

    res.status(200).json({
      totalDays,
      habits: sortedHabits,
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}