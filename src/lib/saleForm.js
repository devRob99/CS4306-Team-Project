// Shared rules for the Create a sale form: list parsing, validation and building the sale object.
// Used by CreateSaleForm (instant feedback in the browser) and the createSale server action (the real check).

import { uniqueTags } from "@/lib/formatSale";

// Splits text into a clean list, e.g. "a, b,, c" -> ["a", "b", "c"].
// Takes: the text and what separates the pieces ("," or a new line). Returns: an array of trimmed, non-empty strings.
export function parseList(text, separator) {
    return text
        .split(separator)
        .map((value) => value.trim())
        .filter(Boolean);
}

// Checks the required fields and the time order.
// Takes: the form values. Returns: an object of error messages by field name (empty object = no errors).
export function validateSale(values) {
    const errors = {};

    if (!values.title.trim()) {
        errors.title = "Title is required.";
    }

    if (!values.address.trim()) {
        errors.address = "Address is required.";
    }

    if (!values.date) {
        errors.date = "Date is required.";
    }

    if (!values.startTime) {
        errors.startTime = "Start time is required.";
    }

    if (!values.endTime) {
        errors.endTime = "End time is required.";
    }

    // Times are "HH:MM" strings, so comparing them as text works ("09:00" < "13:00")
    if (values.startTime && values.endTime && values.endTime <= values.startTime) {
        errors.endTime = "End time must be after start time.";
    }

    return errors;
}

// Turns the raw form text into a clean sale object, ready to save.
// Takes: the form values. Returns: the sale with trimmed text, a tags array and an items array.
export function buildSaleDraft(values) {
    return {
        title: values.title.trim(),
        address: values.address.trim(),
        date: values.date,
        startTime: values.startTime,
        endTime: values.endTime,
        description: values.description.trim(),
        // Tags are lowercased and repeats removed, so "Clothes, clothes" saves as just ["clothes"]
        tags: uniqueTags(parseList(values.tags, ",")),
        items: parseList(values.items, "\n"),
    };
}