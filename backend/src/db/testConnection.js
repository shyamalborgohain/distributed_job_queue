const pool = require("./pool.js");

const testInsert = async () => {
    try {
        // const result = await pool.query("SELECT NOW()");
        // console.log("Database Connected:", result.rows[0]);
        const query = `
        INSERT INTO jobs (type, payload)
        VALUES($1, $2)
        RETURNING *
        `;

        const values = [
            "email",
            {to: "alice@example.com", subject: "Welcome"}
        ];

        const result = await pool.query(query, values);

        console.log("Job Inserted:", result.rows[0]);
    } catch (error) {
        console.log("Database Connection Failed:", error.message);
    } finally {
        await pool.end();
    }
};

testInsert();