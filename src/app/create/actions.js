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

    // BACKEND: save the sale to the `sales` table and get its new id back.
    // Form names are camelCase (startTime); database columns are snake_case (start_time).
    const { data: savedSale, error: saleError } = await supabase
        .from("sales")
        .insert({
            title: sale.title,
            address: sale.address,
            sale_date: sale.date,
            start_time: sale.startTime,
            end_time: sale.endTime,
            description: sale.description || null,
            tags: sale.tags,
            //Coordinates from geocodeAddress, so the sale can be shown on map
            latitude: coords.latitude,
            longitude: coords.longitude,
        })
        .select()
        .single();

    if (saleError) {
        return { type: "error", text: "Could not save sale: " + saleError.message };
    }

    // BACKEND: save each item to the `sale_items` table, linked to the new sale by its id
    if (sale.items.length > 0) {
        const { error: itemsError } = await supabase
            .from("sale_items")
            .insert(sale.items.map((name) => ({ sale_id: savedSale.id, name })));
        if (itemsError) {
            return {
                type: "error",
                text: "Sale saved, but items failed: " + itemsError.message,
                saleId: savedSale.id,
            };
        }
    }

    return {
        type: "success",
        text: "Your sale is live. Buyers can now find it on Browse.",
        saleId: savedSale.id,
    };
}