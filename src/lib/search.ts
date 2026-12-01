/** "Đạm Phương Nam" matches "dam phuong": lower case, no accents, đ as d (as the web's search). */
export const fold = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D").toLowerCase();
