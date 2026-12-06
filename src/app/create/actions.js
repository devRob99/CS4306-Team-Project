'use server';

import { createClient } from "@/lib/supabase/server";
import { validateSale, buildSaleDraft } from "@/lib/saleForm";
import { geocodeAddress } from "@/lib/geocode";

// Server Action: checks and saves a new sale (and its items) to Supabase.
// Takes: the raw form values. Returns: { type: "success" | "error", text, saleId?, fieldErrors? }.
export async function createSale(values) {
    const fields = ["title", "address", "date", "startTime", "endTime", "description", "tags", "items"];
    const input = {};
    for (const name of fields) {
        input[name] = typeof values?.[name] === "string" ? values[name] : "";
    }

    const fieldErrors = validateSale(input);
    if (Object.keys(fieldErrors).length > 0) {
        return { type: "error", text: "Please fix the highlighted fields.", fieldErrors };
    }

    const sale = buildSaleDraft(input);

    // Look up the address before saving, so we never store a sale without coordinates
    // geocodeAddress returns null if the address isn't found, and throws on setup or network problems
    let coords;
    try {
        coords = await geocodeAddress(sale.address);
    } catch (err) {
        // Details go to the server terminal only. The user gets a message they can act on
        console.error("Geocoding failed:", err);
        return { type: "error",
            text: "We couldn't check the address right now. " +
                "Please try again in a moment.",
        };
    }

    if (!coords) {
        return {
            type: "error",
            text: "Please fix the highlighted fields.",
            fieldErrors: {
                address: "We couldn't find that address. " +
                    "Check the street, city and state.",
            },
        };
    }

    const supabase = await createClient();

    // BACKEND: save the sale and its items in ONE database transaction.
    // create_sale_with_items (supabase/functions.sql) rolls back both inserts
    // if either fails, so a sale is never saved without its items.
    const { data: saleId, error } = await supabase.rpc("create_sale_with_items", {
        p_title: sale.title,
        p_address: sale.address,
        p_sale_date: sale.date,
        p_start_time: sale.startTime,
        p_end_time: sale.endTime,
        p_description: sale.description || null,
        p_tags: sale.tags,
        p_latitude: coords.latitude,
        p_longitude: coords.longitude,
        p_items: sale.items,
    });

    if (error) {
        return {
            type: "error", text: "Could not save sale: " + error.message
        };
    }

    return {
        type: "success",
        text: "Your sale is live. Buyers can now find it on Browse.",
        saleId,
    };
}