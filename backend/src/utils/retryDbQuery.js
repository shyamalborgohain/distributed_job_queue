async function retryDbQuery(query, params, maxRetries =3) {
    for (let attempt = 1; attempt <= maxRetries; attempt++) {
        try {
            return await query(params);
        } catch (error) {
            console.error(`Database query failed (attempt ${attempt}/${maxRetries}):`, error.message);

            if (attempt == maxRetries) {
                throw error;
            }

            await new Promise(resolve => setTimeout(resolve, 1000));
        }
    }
}

module.exports = retryDbQuery;