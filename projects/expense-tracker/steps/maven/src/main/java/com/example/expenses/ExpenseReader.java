package com.example.expenses;

import java.io.IOException;
import java.io.Reader;
import java.nio.file.Files;
import java.nio.file.Path;

import org.apache.commons.csv.CSVFormat;
import org.apache.commons.csv.CSVRecord;

public class ExpenseReader {

    public static void main(String[] args) throws IOException {
        CSVFormat format = CSVFormat.DEFAULT.builder().setHeader().setSkipHeaderRecord(true).get();
        long total = 0;
        try (Reader reader = Files.newBufferedReader(Path.of("expenses.csv"))) {
            for (CSVRecord row : format.parse(reader)) {
                IO.println(row.get("note") + ": " + row.get("amount"));
                total += Long.parseLong(row.get("amount"));
            }
        }
        IO.println("Total: " + total);
    }
}
