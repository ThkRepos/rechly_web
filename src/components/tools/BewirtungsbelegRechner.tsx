"use client";

import React, { useState, useMemo } from "react";
import { Printer } from "lucide-react";
import dayjs from "dayjs";
import DecimalInput from "@/components/DecimalInput";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { DatePicker } from "@/components/ui/date-picker";
import { Input } from "@/components/ui/input";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Textarea } from "@/components/ui/textarea";
import { formatAmountGerman } from "@/lib/currencyUtils";

export default function BewirtungsbelegRechner() {
    const [billDate, setBillDate] = useState<string>(dayjs().format("YYYY-MM-DD"));
    const [restaurantName, setRestaurantName] = useState<string>("Restaurant Zur Post");
    const [participants, setParticipants] = useState<string>("Max Mustermann (Gastgeber), Thomas Becker (Kunde Becker GmbH)");
    const [businessPurpose, setBusinessPurpose] = useState<string>("Besprechung Projektumfang Q3 / Verhandlung Rahmenvertrag 2026");
    const [foodGross, setFoodGross] = useState<number>(148.50);
    const [tipAmount, setTipAmount] = useState<number>(15.00);
    const [vatRate, setVatRate] = useState<number>(19);

    const calc = useMemo(() => {
        const netFood = foodGross / (1 + vatRate / 100);
        const vatFood = foodGross - netFood;

        // § 4 Abs. 5 Nr. 2 EStG: 70% operational / 30% private
        // Tip has 0% VAT
        const totalNetExpenses = netFood + tipAmount;
        const deductibleExpenses70 = Math.round(totalNetExpenses * 0.70 * 100) / 100;
        const nonDeductibleExpenses30 = Math.round(totalNetExpenses * 0.30 * 100) / 100;

        // 100% full VAT deduction if entitled to Vorsteuerabzug!
        const fullVatDeduction = Math.round(vatFood * 100) / 100;
        const totalTaxRelief = deductibleExpenses70 + fullVatDeduction;
        const totalPaid = foodGross + tipAmount;

        return {
            netFood: Math.round(netFood * 100) / 100,
            vatFood: fullVatDeduction,
            totalPaid: Math.round(totalPaid * 100) / 100,
            deductibleExpenses70,
            nonDeductibleExpenses30,
            fullVatDeduction,
            totalTaxRelief: Math.round(totalTaxRelief * 100) / 100 };
    }, [foodGross, tipAmount, vatRate]);

    const handlePrint = () => {
        if (typeof window !== "undefined") {
            window.print();
        }
    };

    return (
        <div>
            {/* Input & Form Area */}
            <div
                style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))",
                    gap: 20,
                    marginBottom: 28 }}
            >
                <div>
                    <label style={{ display: "block", fontSize: 13, fontWeight: 700, marginBottom: 4, color: "#334155" }}>
                        Bewirtungsdatum *
                    </label>
                    <DatePicker
                        value={dayjs(billDate)}
                        onChange={(d) => setBillDate(d ? d.format("YYYY-MM-DD") : dayjs().format("YYYY-MM-DD"))}
                        format="DD.MM.YYYY"
                        style={{ width: "100%" }}
                    />
                </div>

                <div>
                    <label style={{ display: "block", fontSize: 13, fontWeight: 700, marginBottom: 4, color: "#334155" }}>
                        Gaststätte / Restaurant & Ort *
                    </label>
                    <Input
                        value={restaurantName}
                        onChange={(e) => setRestaurantName(e.target.value)}
                    />
                </div>

                <div>
                    <label style={{ display: "block", fontSize: 13, fontWeight: 700, marginBottom: 4, color: "#334155" }}>
                        Rechnungsbetrag laut Beleg (brutto) *
                    </label>
                    <DecimalInput
                        min={1}
                        max={50000}
                        step={10}
                        value={foodGross}
                        onChange={(val) => setFoodGross(val || 0)}
                        style={{ width: "100%" }}
                        addonAfter="€"
                    />
                </div>

                <div>
                    <label style={{ display: "block", fontSize: 13, fontWeight: 700, marginBottom: 4, color: "#334155" }}>
                        Freiwilliges Trinkgeld (0% USt)
                    </label>
                    <DecimalInput
                        min={0}
                        max={1000}
                        step={2}
                        value={tipAmount}
                        onChange={(val) => setTipAmount(val || 0)}
                        style={{ width: "100%" }}
                        addonAfter="€"
                    />
                </div>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 2fr", gap: 20, marginBottom: 28 }}>
                <div>
                    <label style={{ display: "block", fontSize: 13, fontWeight: 700, marginBottom: 4, color: "#334155" }}>
                        Steuersatz der Speisen/Getränke:
                    </label>
                    <RadioGroup value={String(vatRate)} onValueChange={(v) => setVatRate(Number(v))} className="flex w-full gap-2">
                        <label className="flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-md border border-input px-3 py-2 text-sm has-[[data-state=checked]]:border-primary has-[[data-state=checked]]:bg-primary/10"><RadioGroupItem value="19" />19 %</label>
                        <label className="flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-md border border-input px-3 py-2 text-sm has-[[data-state=checked]]:border-primary has-[[data-state=checked]]:bg-primary/10"><RadioGroupItem value="7" />7 %</label>
                    </RadioGroup>
                </div>

                <div>
                    <label style={{ display: "block", fontSize: 13, fontWeight: 700, marginBottom: 4, color: "#334155" }}>
                        Bewirtete Personen (Name & Firma aller Teilnehmer) *
                    </label>
                    <Input
                        value={participants}
                        onChange={(e) => setParticipants(e.target.value)}
                        placeholder="z. B. Max Mustermann (Gastgeber), Anna Schmidt (Kunde XY GmbH)"
                    />
                </div>
            </div>

            <div style={{ marginBottom: 28 }}>
                <label style={{ display: "block", fontSize: 13, fontWeight: 700, marginBottom: 4, color: "#334155" }}>
                    Konkreter geschäftlicher Anlass (Finanzamt-Pflichtangabe!) *
                </label>
                <Textarea
                    rows={2}
                    value={businessPurpose}
                    onChange={(e) => setBusinessPurpose(e.target.value)}
                    placeholder="Wichtig: Allgemeine Angaben wie 'Arbeitsessen' genügen nicht. Nenne Thema & Projekt."
                />
            </div>

            {/* Calculations Grid */}
            <div
                style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
                    gap: 16,
                    marginBottom: 32 }}
            >
                <Card style={{ borderRadius: 10, border: "1px solid #e2e8f0" }}>
                    <CardContent>
                    <span className="text-muted-foreground" style={{ fontSize: 12, textTransform: "uppercase", fontWeight: 700 }}>
                        Gesamtzahlung (inkl. Trinkgeld)
                    </span>
                    <div style={{ fontSize: 24, fontWeight: 900, color: "#0f172a", marginTop: 4 }}>
                        {formatAmountGerman(calc.totalPaid)} €
                    </div>
                    </CardContent>
                </Card>

                <Card
                    style={{
                        borderRadius: 10,
                        border: "2px solid #16a34a",
                        background: "#f0fdf4" }}
                >
                    <CardContent>
                    <span style={{ fontSize: 12, textTransform: "uppercase", fontWeight: 800, color: "#166534" }}>
                        70 % Betriebsausgabe (§ 4 EStG)
                    </span>
                    <div style={{ fontSize: 26, fontWeight: 900, color: "#15803d", marginTop: 4 }}>
                        {formatAmountGerman(calc.deductibleExpenses70)} €
                    </div>
                    <div style={{ fontSize: 12, color: "#166534", marginTop: 2 }}>
                        Steuerlich voll abzugsfähig
                    </div>
                    </CardContent>
                </Card>

                <Card style={{ borderRadius: 10, border: "1px solid #e2e8f0" }}>
                    <CardContent>
                    <span className="text-muted-foreground" style={{ fontSize: 12, textTransform: "uppercase", fontWeight: 700 }}>
                        30 % Nicht abziehbar
                    </span>
                    <div style={{ fontSize: 24, fontWeight: 900, color: "#dc2626", marginTop: 4 }}>
                        {formatAmountGerman(calc.nonDeductibleExpenses30)} €
                    </div>
                    <div style={{ fontSize: 12, color: "#64748b", marginTop: 2 }}>
                        Privatanteil nach EStG
                    </div>
                    </CardContent>
                </Card>

                <Card style={{ borderRadius: 10, border: "1px solid #e2e8f0" }}>
                    <CardContent>
                    <span className="text-muted-foreground" style={{ fontSize: 12, textTransform: "uppercase", fontWeight: 700 }}>
                        100 % Vorsteuerabzug
                    </span>
                    <div style={{ fontSize: 24, fontWeight: 900, color: "#2855d9", marginTop: 4 }}>
                        {formatAmountGerman(calc.fullVatDeduction)} €
                    </div>
                    <div style={{ fontSize: 12, color: "#64748b", marginTop: 2 }}>
                        Voll vom Finanzamt erstattet
                    </div>
                    </CardContent>
                </Card>
            </div>

            {/* Printable Form Preview */}
            <Card style={{ borderRadius: 12, border: "1px solid #cbd5e1" }}>
                <CardHeader className="flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-center sm:gap-4">
                    <CardTitle>Druckfertiger Bewirtungsbeleg nach BMF-Vorgaben</CardTitle>
                    <Button onClick={handlePrint} style={{ background: "#2855d9" }}>
                        <Printer /> Drucken / Als PDF speichern
                    </Button>
                </CardHeader>
                <CardContent>
                <div
                    style={{
                        border: "2px dashed #94a3b8",
                        padding: 24,
                        borderRadius: 8,
                        background: "#ffffff",
                        color: "#0f172a" }}
                >
                    <h3 style={{ margin: "0 0 16px 0", fontSize: 18, borderBottom: "1px solid #cbd5e1", paddingBottom: 8 }}>
                        BEWIRTUNGSBELEG (Eigenbeleg zum Gaststättenbeleg nach § 4 Abs. 5 Nr. 2 EStG)
                    </h3>

                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16, fontSize: 14, marginBottom: 16 }}>
                        <div>
                            <strong>Tag der Bewirtung:</strong> {dayjs(billDate).format("DD.MM.YYYY")}
                        </div>
                        <div>
                            <strong>Ort der Bewirtung:</strong> {restaurantName}
                        </div>
                    </div>

                    <div style={{ fontSize: 14, marginBottom: 12 }}>
                        <strong>Bewirtete Personen:</strong> {participants}
                    </div>

                    <div style={{ fontSize: 14, marginBottom: 16 }}>
                        <strong>Konkreter geschäftlicher Anlass:</strong> {businessPurpose}
                    </div>

                    <div
                        style={{
                            background: "#f8fafc",
                            padding: 12,
                            borderRadius: 6,
                            border: "1px solid #e2e8f0",
                            fontSize: 14,
                            marginBottom: 20 }}
                    >
                        <div>Rechnungsbetrag Speisen/Getränke: {formatAmountGerman(foodGross)} € (inkl. {vatRate}% USt)</div>
                        <div>Trinkgeld (gesondert quittiert): {formatAmountGerman(tipAmount)} €</div>
                        <div style={{ fontWeight: 800, marginTop: 4 }}>
                            Gesamtbetrag: {formatAmountGerman(calc.totalPaid)} € | 70% abzugsfähig: {formatAmountGerman(calc.deductibleExpenses70)} € | 100% Vorsteuer: {formatAmountGerman(calc.fullVatDeduction)} €
                        </div>
                    </div>

                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 32, marginTop: 32 }}>
                        <div>
                            <div style={{ borderBottom: "1px solid #000000", height: 32 }}></div>
                            <div style={{ fontSize: 12, color: "#64748b", marginTop: 4 }}>Ort, Datum</div>
                        </div>
                        <div>
                            <div style={{ borderBottom: "1px solid #000000", height: 32 }}></div>
                            <div style={{ fontSize: 12, color: "#64748b", marginTop: 4 }}>Unterschrift des Bewirtenden / Steuerpflichtigen</div>
                        </div>
                    </div>
                </div>
            </CardContent>
            </Card>
        </div>
    );
}
